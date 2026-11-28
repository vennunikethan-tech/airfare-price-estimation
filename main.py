"""
AIRFAREQ — Commercial Airfare Intelligence & Price Estimation Platform
=======================================================================
A production-ready FastAPI backend serving the tuned Scikit-Learn Machine
Learning Pipeline, integrated with PostgreSQL (airfareq_db) for search and
prediction persistence, SQLite analytical storage for historical flight records,
and serving the unified 4-dashboard web application.

Stakeholder Dashboards Served:
  1. Citizen Dashboard (Public airfare estimation & flight recommendations)
  2. Travel Agent Dashboard (Comparative intelligence, charts & PDF quotations)
  3. Administrator Dashboard (Model telemetry, PostgreSQL stats, testing, dataset explorer, CSV validator, audit logs)
  4. Airline Analyst Dashboard (Dynamic dataset analytics & interactive Chart.js visualizations)
"""

import os
import gc
import json
import time
import sqlite3
import logging
from datetime import datetime, date
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, status, Query, UploadFile, File, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from sqlalchemy import func

# Database and ORM models
from database import get_db, check_db_connection, engine
from models import PredictionSearch, PredictionResult

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("airfareq")

# File path resolution helper
def resolve_file_path(default_name: str, alt_subfolder: str = "ml") -> str:
    candidates = [
        os.environ.get(default_name.upper().replace(".", "_")),
        os.path.join(alt_subfolder, default_name),
        default_name,
        os.path.join(os.path.dirname(__file__), alt_subfolder, default_name),
        os.path.join(os.path.dirname(__file__), default_name),
    ]
    for c in candidates:
        if c and os.path.exists(c):
            return c
    return default_name

MODEL_PATH = resolve_file_path("airfare_model.pkl")
METRICS_PATH = resolve_file_path("model_metrics.json")
DB_PATH = os.path.join(os.path.dirname(__file__), "airfareq.db")
CSV_PATH = os.path.join(os.path.dirname(__file__), "Cleaned_Airfare_Dataset_With_Dates.csv")
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "frontend")

# Standard route distance lookup table (km) between Indian metro airports
ROUTE_DISTANCE_MAP = {
    ("Bangalore", "Chennai"): 267.9,
    ("Bangalore", "Delhi"): 1708.8,
    ("Bangalore", "Hyderabad"): 456.1,
    ("Bangalore", "Kolkata"): 1546.8,
    ("Bangalore", "Mumbai"): 834.4,
    ("Chennai", "Bangalore"): 267.9,
    ("Chennai", "Delhi"): 1759.4,
    ("Chennai", "Hyderabad"): 507.8,
    ("Chennai", "Kolkata"): 1385.2,
    ("Chennai", "Mumbai"): 1033.5,
    ("Delhi", "Bangalore"): 1708.8,
    ("Delhi", "Chennai"): 1759.4,
    ("Delhi", "Hyderabad"): 1265.6,
    ("Delhi", "Kolkata"): 1312.4,
    ("Delhi", "Mumbai"): 1137.1,
    ("Hyderabad", "Bangalore"): 456.1,
    ("Hyderabad", "Chennai"): 507.8,
    ("Hyderabad", "Delhi"): 1265.6,
    ("Hyderabad", "Kolkata"): 1207.2,
    ("Hyderabad", "Mumbai"): 622.7,
    ("Kolkata", "Bangalore"): 1546.8,
    ("Kolkata", "Chennai"): 1385.2,
    ("Kolkata", "Delhi"): 1312.4,
    ("Kolkata", "Hyderabad"): 1207.2,
    ("Kolkata", "Mumbai"): 1665.7,
    ("Mumbai", "Bangalore"): 834.4,
    ("Mumbai", "Chennai"): 1033.5,
    ("Mumbai", "Delhi"): 1137.1,
    ("Mumbai", "Hyderabad"): 622.7,
    ("Mumbai", "Kolkata"): 1665.7,
}

SUPPORTED_CITIES = ["Delhi", "Mumbai", "Bangalore", "Kolkata", "Hyderabad", "Chennai"]
SUPPORTED_AIRLINES = ["SpiceJet", "AirAsia", "Vistara", "GO_FIRST", "Indigo", "Air_India"]
SUPPORTED_CLASSES = ["Economy", "Business"]

# Global singletons
model_pipeline = None
model_metadata = {}
api_start_time = time.time()
request_counters = {
    "total_predictions": 0,
    "successful_predictions": 0,
    "failed_predictions": 0,
    "total_latency_ms": 0.0
}


def get_sqlite_db():
    """Context-friendly SQLite connection with row factory for analytics dataset."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_database_if_needed():
    """Ensure SQLite historical dataset tables and route index exist for Analyst queries."""
    if not os.path.exists(DB_PATH):
        logger.info("Initializing SQLite analytics cache from CSV...")
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        if os.path.exists(CSV_PATH):
            df = pd.read_csv(CSV_PATH)
            df.to_sql("flights", conn, if_exists="replace", index=False)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_f_src ON flights(source_city)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_f_dest ON flights(destination_city)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_f_air ON flights(airline)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_f_cls ON flights(class)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_f_stops ON flights(stops)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_f_route ON flights(source_city, destination_city, class)")

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS route_itineraries AS
            SELECT 
                source_city,
                destination_city,
                class,
                airline,
                stops,
                flight,
                departure_time,
                arrival_time,
                ROUND(AVG(duration), 2) as duration,
                ROUND(AVG(route_distance), 1) as route_distance,
                COUNT(*) as frequency
            FROM flights
            GROUP BY source_city, destination_city, class, airline, stops, flight, departure_time, arrival_time
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_ri_search ON route_itineraries(source_city, destination_city, class)")

        cursor.execute("""
        CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            action_type TEXT NOT NULL,
            details TEXT,
            status TEXT DEFAULT 'success'
        )
        """)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS system_config (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            description TEXT
        )
        """)
        default_configs = [
            ("logging_enabled", "true", "Enable database logging for prediction requests"),
            ("max_search_results", "12", "Maximum flight options returned per search"),
            ("default_sort_order", "price_asc", "Default sort order (price_asc, duration_asc)"),
            ("reference_booking_date", "2026-11-14", "Reference booking baseline date"),
            ("min_days_left", "1", "Minimum advance booking days"),
            ("max_days_left", "49", "Maximum advance booking days supported by dataset")
        ]
        cursor.executemany("INSERT OR REPLACE INTO system_config (key, value, description) VALUES (?, ?, ?)", default_configs)
        cursor.execute("""
        INSERT INTO activity_logs (timestamp, action_type, details, status)
        VALUES (datetime('now'), 'SYSTEM_INIT', 'AIRFAREQ storage initialized', 'success')
        """)
        conn.commit()
        conn.close()
        logger.info("SQLite analytics initialization finished.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load the machine learning pipeline and verify database connectivity at startup."""
    global model_pipeline, model_metadata
    logger.info("Initializing AIRFAREQ API...")

    init_database_if_needed()

    # Verify PostgreSQL connectivity
    pg_status = check_db_connection()
    if pg_status["status"] == "connected":
        logger.info("PostgreSQL database '%s' connected successfully (%s ms).", pg_status["database"], pg_status["latency_ms"])
    else:
        logger.warning("PostgreSQL database connection alert: %s", pg_status["error"])

    # Load Model Pipeline
    active_model_path = resolve_file_path("airfare_model.pkl")
    if os.path.exists(active_model_path):
        try:
            logger.info("Loading model pipeline from %s ...", active_model_path)
            model_pipeline = joblib.load(active_model_path)
            if hasattr(model_pipeline, "named_steps") and "regressor" in model_pipeline.named_steps:
                reg = model_pipeline.named_steps["regressor"]
                if hasattr(reg, "n_jobs"):
                    reg.n_jobs = 1
            gc.collect()
            logger.info("Model pipeline loaded successfully (n_jobs=1 configured).")
        except Exception as e:
            logger.error("Failed to load model pipeline: %s", e)
            model_pipeline = None
    else:
        logger.warning("Model file not found at %s.", active_model_path)

    active_metrics_path = resolve_file_path("model_metrics.json")
    if os.path.exists(active_metrics_path):
        try:
            with open(active_metrics_path, "r") as f:
                model_metadata = json.load(f)
            logger.info("Loaded model metrics from %s", active_metrics_path)
        except Exception as e:
            logger.warning("Could not read %s: %s", active_metrics_path, e)
            model_metadata = {}

    yield
    logger.info("Shutting down AIRFAREQ API...")


app = FastAPI(
    title="AIRFAREQ — Commercial Airfare Intelligence Platform",
    description="High-performance machine learning backend for Indian domestic flight price estimation, integrated with PostgreSQL.",
    version="2.1.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -------------------------------------------------------------------------
# Schemas
# -------------------------------------------------------------------------

class FlightPredictionRequest(BaseModel):
    airline: str = Field(..., description="Operating airline", examples=["SpiceJet"])
    source_city: str = Field(..., description="Departure city", examples=["Delhi"])
    destination_city: str = Field(..., description="Arrival city", examples=["Mumbai"])
    departure_time: str = Field(..., description="Departure time slot", examples=["Evening"])
    arrival_time: str = Field(..., description="Arrival time slot", examples=["Night"])
    stops: str = Field(..., description="Intermediate stops ('zero', 'one', 'two_or_more')", examples=["zero"])
    class_type: str = Field(..., alias="class", description="Cabin class ('Economy' or 'Business')", examples=["Economy"])
    duration: float = Field(..., gt=0.0, description="Journey duration in hours", examples=[2.17])
    days_left: int = Field(..., ge=1, le=365, description="Days left until departure", examples=[7])
    route_distance: Optional[float] = Field(default=None, gt=0.0, description="Route distance in km")

    @field_validator("stops")
    @classmethod
    def normalize_stops(cls, v: str) -> str:
        clean = v.strip().lower()
        mapping = {
            "0": "zero", "zero": "zero", "none": "zero", "non-stop": "zero", "direct": "zero",
            "1": "one", "one": "one", "2": "two_or_more", "two": "two_or_more",
            "two_or_more": "two_or_more", "2+": "two_or_more"
        }
        return mapping.get(clean, clean)

    @field_validator("class_type")
    @classmethod
    def normalize_class(cls, v: str) -> str:
        clean = v.strip().capitalize()
        return clean if clean in ["Economy", "Business"] else clean

    class Config:
        populate_by_name = True


class FlightPredictionResponse(BaseModel):
    predicted_airfare: float
    currency: str = "INR"
    selected_model: str
    prediction_status: str
    features_used: dict


class BatchFlightPredictionRequest(BaseModel):
    flights: List[FlightPredictionRequest]


class BatchFlightPredictionResponse(BaseModel):
    predictions: List[FlightPredictionResponse]
    total_processed: int
    currency: str = "INR"


class CitizenSearchRequest(BaseModel):
    departure_date: str = Field(..., description="Date of departure (YYYY-MM-DD)", examples=["2026-11-28"])
    source_city: str = Field(..., description="Source metro city", examples=["Delhi"])
    destination_city: str = Field(..., description="Destination metro city", examples=["Mumbai"])
    class_type: str = Field(default="Economy", description="Cabin travel class", examples=["Economy"])


class AdminConfigUpdateRequest(BaseModel):
    configs: Dict[str, str]


# -------------------------------------------------------------------------
# Helper Functions
# -------------------------------------------------------------------------

def resolve_route_distance(source: str, destination: str, provided_distance: Optional[float] = None) -> float:
    if provided_distance is not None and provided_distance > 0:
        return float(provided_distance)
    key = (source.strip(), destination.strip())
    if key in ROUTE_DISTANCE_MAP:
        return ROUTE_DISTANCE_MAP[key]
    rev_key = (destination.strip(), source.strip())
    if rev_key in ROUTE_DISTANCE_MAP:
        return ROUTE_DISTANCE_MAP[rev_key]
    return 1168.23


def calculate_days_left(dep_date_str: str) -> int:
    """Calculate days left from today or baseline, clamped to dataset bounds (1-49)."""
    try:
        dep_date = datetime.strptime(dep_date_str.strip(), "%Y-%m-%d").date()
        today = date.today()
        diff = (dep_date - today).days
        if diff < 1:
            return 1
        elif diff > 49:
            return 49
        return diff
    except Exception:
        return 7


def record_activity_log(action_type: str, details: str, status: str = "success"):
    """Record admin actions to SQLite activity log."""
    try:
        conn = get_sqlite_db()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO activity_logs (timestamp, action_type, details, status)
            VALUES (datetime('now'), ?, ?, ?)
        """, (action_type, details, status))
        conn.commit()
        conn.close()
    except Exception as e:
        logger.warning("Could not write activity log: %s", e)


# -------------------------------------------------------------------------
# Web App & Static Mounting
# -------------------------------------------------------------------------

if os.path.exists(FRONTEND_DIR):
    app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")


@app.get("/", tags=["Application"])
def serve_index():
    """Serves the unified AIRFAREQ frontend single page application."""
    index_file = os.path.join(FRONTEND_DIR, "index.html")
    if os.path.exists(index_file):
        return FileResponse(index_file)
    return {
        "message": "AIRFAREQ API is active. Frontend directory located at /static.",
        "docs": "/docs",
        "health": "/health"
    }


# -------------------------------------------------------------------------
# Health & Status Endpoints
# -------------------------------------------------------------------------

@app.get("/health", tags=["System"])
def health_check():
    """Health check endpoint verifying model pipeline and PostgreSQL database connectivity."""
    is_loaded = model_pipeline is not None
    model_name = model_metadata.get("selected_model", "RandomForestRegressor (Tuned Pipeline)")
    eval_metrics = model_metadata.get("evaluation_metrics", {})
    pg_status = check_db_connection()

    return {
        "status": "healthy" if (is_loaded and pg_status["status"] == "connected") else "degraded",
        "model_loaded": is_loaded,
        "model_name": model_name,
        "database": {
            "type": "PostgreSQL",
            "name": pg_status["database"],
            "status": pg_status["status"],
            "latency_ms": pg_status["latency_ms"]
        },
        "performance_metrics": {
            "test_r2": eval_metrics.get("test_r2", 0.9856),
            "test_mae_inr": eval_metrics.get("test_mae", 1172.17),
            "test_rmse_inr": eval_metrics.get("test_rmse", 2727.86)
        },
        "uptime_seconds": round(time.time() - api_start_time, 1)
    }


# -------------------------------------------------------------------------
# Core Prediction & PostgreSQL Persistence Workflow
# -------------------------------------------------------------------------

@app.post("/predict", response_model=FlightPredictionResponse, tags=["Prediction"])
def predict_airfare(request: FlightPredictionRequest):
    """Predict flight airfare for a single complete itinerary."""
    t0 = time.time()
    if model_pipeline is None:
        request_counters["failed_predictions"] += 1
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Trained model pipeline not loaded."
        )

    try:
        resolved_dist = resolve_route_distance(request.source_city, request.destination_city, request.route_distance)
        feature_dict = {
            "airline": request.airline,
            "source_city": request.source_city,
            "departure_time": request.departure_time,
            "stops": request.stops,
            "arrival_time": request.arrival_time,
            "destination_city": request.destination_city,
            "class": request.class_type,
            "duration": float(request.duration),
            "days_left": int(request.days_left),
            "route_distance": float(resolved_dist)
        }

        input_df = pd.DataFrame([feature_dict])
        pred_val = float(model_pipeline.predict(input_df)[0])
        pred_val = round(max(1000.0, pred_val), 2)
        latency = (time.time() - t0) * 1000.0

        request_counters["total_predictions"] += 1
        request_counters["successful_predictions"] += 1
        request_counters["total_latency_ms"] += latency

        model_name = model_metadata.get("selected_model", "RandomForestRegressor (Tuned Pipeline)")
        return FlightPredictionResponse(
            predicted_airfare=pred_val,
            currency="INR",
            selected_model=model_name,
            prediction_status="success",
            features_used=feature_dict
        )
    except Exception as e:
        request_counters["failed_predictions"] += 1
        logger.exception("Inference error: %s", e)
        raise HTTPException(status_code=500, detail=f"Inference error: {str(e)}")


@app.post("/predict/batch", response_model=BatchFlightPredictionResponse, tags=["Prediction"])
def predict_airfare_batch(batch_request: BatchFlightPredictionRequest):
    """Predict flight airfare for a batch of flight itineraries."""
    if model_pipeline is None:
        raise HTTPException(status_code=503, detail="Trained model pipeline not loaded.")

    try:
        rows = []
        for req in batch_request.flights:
            dist = resolve_route_distance(req.source_city, req.destination_city, req.route_distance)
            rows.append({
                "airline": req.airline,
                "source_city": req.source_city,
                "departure_time": req.departure_time,
                "stops": req.stops,
                "arrival_time": req.arrival_time,
                "destination_city": req.destination_city,
                "class": req.class_type,
                "duration": float(req.duration),
                "days_left": int(req.days_left),
                "route_distance": float(dist)
            })

        input_df = pd.DataFrame(rows)
        preds = model_pipeline.predict(input_df)
        model_name = model_metadata.get("selected_model", "RandomForestRegressor (Tuned Pipeline)")

        results = []
        for feat, pred in zip(rows, preds):
            results.append(FlightPredictionResponse(
                predicted_airfare=round(max(1000.0, float(pred)), 2),
                currency="INR",
                selected_model=model_name,
                prediction_status="success",
                features_used=feat
            ))

        return BatchFlightPredictionResponse(
            predictions=results,
            total_processed=len(results),
            currency="INR"
        )
    except Exception as e:
        logger.exception("Batch prediction error: %s", e)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/citizen/predict", tags=["Citizen & Agent"])
def citizen_predict(req: CitizenSearchRequest, db: Session = Depends(get_db)):
    """
    Citizen & Travel Agent core search endpoint.
    Workflow:
      1. Receives 4 user inputs: departure_date, source_city, destination_city, class_type.
      2. Validates inputs.
      3. Generates predictions using the existing Scikit-Learn ML pipeline.
      4. Persists 1 record in PostgreSQL 'prediction_searches'.
      5. Persists every generated airline prediction in PostgreSQL 'prediction_results' linked by search_id.
      6. Commits all records in a single database transaction (rolls back on any error).
      7. Returns the actual predictions and search_id to the frontend.
    """
    t0 = time.time()
    source = req.source_city.strip()
    dest = req.destination_city.strip()
    cls_type = req.class_type.strip().capitalize()
    if cls_type not in ["Economy", "Business"]:
        cls_type = "Economy"

    if source.lower() == dest.lower():
        raise HTTPException(status_code=400, detail="Source and Destination cities cannot be the same.")

    if source not in SUPPORTED_CITIES or dest not in SUPPORTED_CITIES:
        raise HTTPException(
            status_code=400,
            detail=f"City not supported. Supported metro airports: {', '.join(SUPPORTED_CITIES)}"
        )

    # Validate departure date format and ensure it is not in the past
    try:
        dep_date_parsed = datetime.strptime(req.departure_date.strip(), "%Y-%m-%d").date()
    except (ValueError, AttributeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid departure date format. Please supply YYYY-MM-DD."
        )

    today = date.today()
    if dep_date_parsed < today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Departure date ({dep_date_parsed}) cannot be in the past. Earliest selectable departure date is today ({today})."
        )

    if model_pipeline is None:
        raise HTTPException(status_code=503, detail="Trained machine learning model is not ready.")

    days_left = calculate_days_left(req.departure_date)
    route_dist = resolve_route_distance(source, dest)

    # Query representative flight schedules for this route and class from analytics table
    conn = get_sqlite_db()
    cursor = conn.cursor()
    query = """
        WITH RankedFlights AS (
            SELECT 
                airline, flight, stops, departure_time, arrival_time, duration, route_distance, frequency,
                ROW_NUMBER() OVER (PARTITION BY airline, stops ORDER BY frequency DESC) as rn
            FROM route_itineraries
            WHERE source_city = ? AND destination_city = ? AND class = ?
        )
        SELECT airline, flight, stops, departure_time, arrival_time, duration, route_distance, frequency
        FROM RankedFlights
        WHERE rn = 1
        ORDER BY airline, stops
    """
    cursor.execute(query, (source, dest, cls_type))
    rows = cursor.fetchall()
    conn.close()

    if not rows:
        operating_airlines = ["Air_India", "Vistara"] if cls_type == "Business" else SUPPORTED_AIRLINES
        default_itins = []
        for a in operating_airlines:
            default_itins.append({
                "airline": a, "flight": f"{a[:2].upper()}-101", "stops": "zero",
                "departure_time": "Morning", "arrival_time": "Afternoon",
                "duration": round(route_dist / 550.0 + 0.5, 2), "route_distance": route_dist, "frequency": 100
            })
    else:
        default_itins = [
            {
                "airline": r["airline"], "flight": r["flight"], "stops": r["stops"],
                "departure_time": r["departure_time"], "arrival_time": r["arrival_time"],
                "duration": float(r["duration"]), "route_distance": float(r["route_distance"]),
                "frequency": int(r["frequency"])
            }
            for r in rows
        ]

    # Prepare DataFrame for ML model prediction
    model_inputs = []
    for item in default_itins:
        model_inputs.append({
            "airline": item["airline"],
            "source_city": source,
            "departure_time": item["departure_time"],
            "stops": item["stops"],
            "arrival_time": item["arrival_time"],
            "destination_city": dest,
            "class": cls_type,
            "duration": float(item["duration"]),
            "days_left": int(days_left),
            "route_distance": float(item["route_distance"])
        })

    input_df = pd.DataFrame(model_inputs)
    preds = model_pipeline.predict(input_df)

    flight_results = []
    airline_groups: Dict[str, Dict[str, Any]] = {}

    overall_cheapest_fare = float("inf")
    overall_cheapest_flight = None

    for itin, pred_fare in zip(default_itins, preds):
        fare = round(max(1000.0, float(pred_fare)), 2)
        flight_item = {
            "airline": itin["airline"],
            "flight": itin["flight"],
            "stops": itin["stops"],
            "departure_time": itin["departure_time"],
            "arrival_time": itin["arrival_time"],
            "duration": itin["duration"],
            "duration_formatted": f"{int(itin['duration'])}h {int((itin['duration'] % 1) * 60)}m",
            "route_distance": itin["route_distance"],
            "predicted_fare": fare,
            "is_cheapest": False
        }
        flight_results.append(flight_item)

        a_name = itin["airline"]
        if a_name not in airline_groups:
            airline_groups[a_name] = {
                "airline": a_name,
                "display_name": a_name.replace("_", " "),
                "min_fare": fare,
                "max_fare": fare,
                "flights": [],
                "operating_class": cls_type,
                "fastest_duration": itin["duration"]
            }
        else:
            if fare < airline_groups[a_name]["min_fare"]:
                airline_groups[a_name]["min_fare"] = fare
            if fare > airline_groups[a_name]["max_fare"]:
                airline_groups[a_name]["max_fare"] = fare
            if itin["duration"] < airline_groups[a_name]["fastest_duration"]:
                airline_groups[a_name]["fastest_duration"] = itin["duration"]

        airline_groups[a_name]["flights"].append(flight_item)

        if fare < overall_cheapest_fare:
            overall_cheapest_fare = fare
            overall_cheapest_flight = flight_item

    if overall_cheapest_flight:
        for f in flight_results:
            if f["flight"] == overall_cheapest_flight["flight"] and f["predicted_fare"] == overall_cheapest_fare:
                f["is_cheapest"] = True
                break

    sorted_airlines = sorted(airline_groups.values(), key=lambda x: x["min_fare"])

    latency = round((time.time() - t0) * 1000.0, 2)
    request_counters["total_predictions"] += len(flight_results)
    request_counters["successful_predictions"] += len(flight_results)
    request_counters["total_latency_ms"] += latency

    # -------------------------------------------------------------
    # Persist search and all prediction results to PostgreSQL in one transaction
    # -------------------------------------------------------------
    try:
        parsed_date = datetime.strptime(req.departure_date.strip(), "%Y-%m-%d").date()
    except Exception:
        parsed_date = date.today()

    try:
        new_search = PredictionSearch(
            departure_date=parsed_date,
            source_city=source,
            destination_city=dest,
            travel_class=cls_type
        )
        db.add(new_search)
        db.flush()  # Populates new_search.id

        results_to_add = []
        for f in flight_results:
            results_to_add.append(
                PredictionResult(
                    search_id=new_search.id,
                    airline=f["airline"],
                    predicted_fare=f["predicted_fare"],
                    departure_time=f["departure_time"],
                    arrival_time=f["arrival_time"],
                    stops=f["stops"],
                    duration=f["duration"]
                )
            )
        db.add_all(results_to_add)
        db.commit()
        db.refresh(new_search)
        persisted_search_id = new_search.id
        logger.info("Successfully persisted search #%d and %d results to PostgreSQL.", persisted_search_id, len(results_to_add))
    except Exception as e:
        db.rollback()
        logger.exception("Failed to persist prediction search to PostgreSQL: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database transaction error: Failed to save prediction search ({str(e)})"
        )

    disclaimer = (
        "Airfare predictions are ML estimates generated by our tuned Scikit-Learn Pipeline (R² = 98.56%) "
        "trained on historical domestic flight patterns and advance booking horizons. "
        "These estimates are provided for financial intelligence and planning. "
        "AIRFAREQ is an analytical platform and does not perform live seat bookings or payment transactions."
    )

    return {
        "status": "success",
        "search_id": persisted_search_id,
        "search_parameters": {
            "source_city": source,
            "destination_city": dest,
            "departure_date": req.departure_date,
            "days_left": days_left,
            "class_type": cls_type,
            "route_distance_km": route_dist
        },
        "cheapest_fare": overall_cheapest_fare,
        "cheapest_airline": overall_cheapest_flight["airline"] if overall_cheapest_flight else None,
        "cheapest_flight": overall_cheapest_flight,
        "airlines": sorted_airlines,
        "all_flights": sorted(flight_results, key=lambda x: x["predicted_fare"]),
        "total_options": len(flight_results),
        "execution_latency_ms": latency,
        "currency": "INR",
        "currency_symbol": "₹",
        "disclaimer": disclaimer
    }


# -------------------------------------------------------------------------
# PostgreSQL History Endpoints
# -------------------------------------------------------------------------

@app.get("/history", tags=["History"])
def get_prediction_history(
    page: int = Query(1, ge=1, description="Page number starting from 1"),
    page_size: int = Query(10, ge=1, le=100, description="Items per page"),
    limit: Optional[int] = Query(None, ge=1, le=100),
    offset: Optional[int] = Query(None, ge=0),
    db: Session = Depends(get_db)
):
    """
    Return recent prediction searches from PostgreSQL with pagination support.
    """
    if limit is not None:
        effective_limit = limit
        effective_offset = offset if offset is not None else 0
        current_page = (effective_offset // effective_limit) + 1
    else:
        effective_limit = page_size
        effective_offset = (page - 1) * page_size
        current_page = page

    total_count = db.query(func.count(PredictionSearch.id)).scalar() or 0
    searches = (
        db.query(PredictionSearch)
        .order_by(PredictionSearch.id.desc())
        .offset(effective_offset)
        .limit(effective_limit)
        .all()
    )

    total_pages = max(1, (total_count + effective_limit - 1) // effective_limit) if total_count > 0 else 1

    return {
        "status": "success",
        "total_searches": total_count,
        "page": current_page,
        "page_size": effective_limit,
        "total_pages": total_pages,
        "searches": [
            {
                "id": s.id,
                "departure_date": s.departure_date.isoformat() if s.departure_date else None,
                "source_city": s.source_city,
                "destination_city": s.destination_city,
                "travel_class": s.travel_class,
                "created_at": s.created_at.strftime("%Y-%m-%d %H:%M:%S") if s.created_at else None,
                "results_count": len(s.results),
                "cheapest_fare": float(s.results[0].predicted_fare) if s.results else None,
                "cheapest_airline": s.results[0].airline if s.results else None
            }
            for s in searches
        ]
    }


@app.get("/history/{search_id}", tags=["History"])
def get_prediction_search_detail(search_id: int, db: Session = Depends(get_db)):
    """
    Return the selected search and all associated prediction results from PostgreSQL.
    """
    search = db.query(PredictionSearch).filter(PredictionSearch.id == search_id).first()
    if not search:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Prediction search #{search_id} was not found."
        )

    return {
        "status": "success",
        "search": search.to_dict()
    }


@app.get("/api/agent/history", tags=["Travel Agent"])
def get_agent_history(limit: int = 10, db: Session = Depends(get_db)):
    """Retrieve recent search history from PostgreSQL for the Travel Agent session."""
    try:
        searches = (
            db.query(PredictionSearch)
            .order_by(PredictionSearch.id.desc())
            .limit(limit)
            .all()
        )
        history = []
        for s in searches:
            cheapest = s.results[0] if s.results else None
            days_left = (s.departure_date - date.today()).days if s.departure_date else 7
            history.append({
                "search_id": s.id,
                "source_city": s.source_city,
                "destination_city": s.destination_city,
                "departure_date": s.departure_date.isoformat() if s.departure_date else None,
                "days_left": max(1, days_left),
                "class_type": s.travel_class,
                "airline": cheapest.airline if cheapest else "N/A",
                "flight": f"{cheapest.airline[:2].upper()}-101" if cheapest else "N/A",
                "predicted_fare": float(cheapest.predicted_fare) if cheapest else 0.0,
                "timestamp": s.created_at.strftime("%Y-%m-%d %H:%M:%S") if s.created_at else None,
                "results_count": len(s.results)
            })
        return {"history": history, "count": len(history)}
    except Exception as e:
        logger.warning("Could not load agent history from PostgreSQL: %s", e)
        return {"history": [], "count": 0}


# -------------------------------------------------------------------------
# Administrator Dashboard Endpoints & Database Telemetry
# -------------------------------------------------------------------------

@app.get("/admin/database/stats", tags=["Administrator"])
def get_database_stats(db: Session = Depends(get_db)):
    """
    Return actual PostgreSQL database connection status, total searches,
    total prediction results, and recent search activity.
    """
    conn_info = check_db_connection()
    try:
        total_searches = db.query(func.count(PredictionSearch.id)).scalar() or 0
        total_results = db.query(func.count(PredictionResult.id)).scalar() or 0

        recent_searches = (
            db.query(PredictionSearch)
            .order_by(PredictionSearch.id.desc())
            .limit(5)
            .all()
        )

        return {
            "status": conn_info["status"],
            "database_name": conn_info["database"],
            "driver": "psycopg (PostgreSQL)",
            "latency_ms": conn_info["latency_ms"],
            "error": conn_info["error"],
            "total_searches": total_searches,
            "total_prediction_results": total_results,
            "recent_activity": [
                {
                    "search_id": s.id,
                    "route": f"{s.source_city} → {s.destination_city}",
                    "departure_date": s.departure_date.isoformat() if s.departure_date else None,
                    "travel_class": s.travel_class,
                    "created_at": s.created_at.strftime("%Y-%m-%d %H:%M:%S") if s.created_at else None,
                    "options_generated": len(s.results),
                    "lowest_fare": float(s.results[0].predicted_fare) if s.results else None,
                    "lowest_airline": s.results[0].airline if s.results else None
                }
                for s in recent_searches
            ]
        }
    except Exception as e:
        logger.exception("Failed to query database statistics: %s", e)
        return {
            "status": "error",
            "database_name": conn_info["database"],
            "error": str(e),
            "total_searches": 0,
            "total_prediction_results": 0,
            "recent_activity": []
        }


@app.get("/api/admin/metrics", tags=["Administrator"])
def get_admin_metrics(db: Session = Depends(get_db)):
    """Return live system monitoring telemetry, PostgreSQL status, model stats, and request counters."""
    conn = get_sqlite_db()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM flights")
    dataset_records = cursor.fetchone()[0]
    conn.close()

    total_reqs = request_counters["total_predictions"]
    avg_latency = (
        round(request_counters["total_latency_ms"] / total_reqs, 2)
        if total_reqs > 0 else 0.0
    )

    pg_status = check_db_connection()
    try:
        pg_searches = db.query(func.count(PredictionSearch.id)).scalar() or 0
        pg_results = db.query(func.count(PredictionResult.id)).scalar() or 0
    except Exception:
        pg_searches = 0
        pg_results = 0

    return {
        "api_status": "online",
        "model_loaded": model_pipeline is not None,
        "model_name": model_metadata.get("selected_model", "RandomForestRegressor (Tuned Pipeline)"),
        "evaluation_metrics": model_metadata.get("evaluation_metrics", {}),
        "dataset_records": dataset_records,
        "postgresql": {
            "status": pg_status["status"],
            "database_name": pg_status["database"],
            "latency_ms": pg_status["latency_ms"],
            "total_searches": pg_searches,
            "total_results": pg_results,
            "error": pg_status["error"]
        },
        "telemetry": {
            "total_predictions_served": total_reqs,
            "successful_predictions": request_counters["successful_predictions"],
            "failed_predictions": request_counters["failed_predictions"],
            "avg_latency_ms": avg_latency,
            "uptime_seconds": round(time.time() - api_start_time, 1)
        },
        "system_spec": {
            "target_environment": "Render Free Tier (512 MiB limit)",
            "active_estimators": 30,
            "inference_workers": 1,
            "n_jobs": 1
        }
    }


@app.get("/api/admin/model", tags=["Administrator"])
def get_admin_model_details():
    """Return model architecture, feature breakdown, and exclusion rationales."""
    return {
        "model_metadata": model_metadata,
        "pipeline_stages": [
            {
                "stage": "preprocessor (ColumnTransformer)",
                "categorical_transformer": "OneHotEncoder(handle_unknown='ignore', sparse_output=False)",
                "numerical_transformer": "StandardScaler()",
                "categorical_features": model_metadata.get("selected_features", {}).get("categorical", []),
                "numerical_features": model_metadata.get("selected_features", {}).get("numerical", [])
            },
            {
                "stage": "regressor",
                "algorithm": "RandomForestRegressor",
                "hyperparameters": model_metadata.get("hyperparameters", {})
            }
        ],
        "excluded_features": model_metadata.get("excluded_features", {})
    }


@app.post("/api/admin/model/test", tags=["Administrator"])
def admin_test_model(request: FlightPredictionRequest):
    """Direct 10-feature testing interface for the ML model pipeline."""
    t0 = time.time()
    if model_pipeline is None:
        raise HTTPException(status_code=503, detail="Trained model pipeline not loaded.")

    try:
        resolved_dist = resolve_route_distance(request.source_city, request.destination_city, request.route_distance)
        feature_dict = {
            "airline": request.airline,
            "source_city": request.source_city,
            "departure_time": request.departure_time,
            "stops": request.stops,
            "arrival_time": request.arrival_time,
            "destination_city": request.destination_city,
            "class": request.class_type,
            "duration": float(request.duration),
            "days_left": int(request.days_left),
            "route_distance": float(resolved_dist)
        }

        input_df = pd.DataFrame([feature_dict])
        pred = float(model_pipeline.predict(input_df)[0])
        pred_fare = round(max(1000.0, pred), 2)
        latency = round((time.time() - t0) * 1000.0, 2)

        record_activity_log(
            "MODEL_TEST",
            f"Tested 10-feature vector ({request.airline}, {request.source_city}->{request.destination_city}). Predicted: ₹{pred_fare}"
        )

        return {
            "status": "success",
            "predicted_fare": pred_fare,
            "currency": "INR",
            "latency_ms": latency,
            "features_submitted": feature_dict,
            "model_version": model_metadata.get("selected_model", "RandomForestRegressor")
        }
    except Exception as e:
        logger.exception("Admin model test failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/admin/dataset/summary", tags=["Administrator"])
def get_dataset_summary():
    """Return dataset statistical overview and column data types."""
    conn = get_sqlite_db()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM flights")
    total_rows = cursor.fetchone()[0]

    cursor.execute("SELECT source_city, COUNT(*) FROM flights GROUP BY source_city")
    city_dist = dict(cursor.fetchall())

    cursor.execute("SELECT airline, COUNT(*) FROM flights GROUP BY airline")
    airline_dist = dict(cursor.fetchall())

    cursor.execute("SELECT class, COUNT(*) FROM flights GROUP BY class")
    class_dist = dict(cursor.fetchall())

    conn.close()

    columns_meta = [
        {"name": "airline", "type": "TEXT", "role": "Categorical Feature", "unique_values": 6},
        {"name": "flight", "type": "TEXT", "role": "Identifier (Excluded from ML)", "unique_values": 1561},
        {"name": "source_city", "type": "TEXT", "role": "Categorical Feature", "unique_values": 6},
        {"name": "departure_time", "type": "TEXT", "role": "Categorical Feature", "unique_values": 6},
        {"name": "stops", "type": "TEXT", "role": "Categorical Feature", "unique_values": 3},
        {"name": "arrival_time", "type": "TEXT", "role": "Categorical Feature", "unique_values": 6},
        {"name": "destination_city", "type": "TEXT", "role": "Categorical Feature", "unique_values": 6},
        {"name": "class", "type": "TEXT", "role": "Categorical Feature", "unique_values": 2},
        {"name": "duration", "type": "REAL", "role": "Numerical Feature (Hours)", "range": "0.83 - 49.83"},
        {"name": "days_left", "type": "INTEGER", "role": "Numerical Feature (Days)", "range": "1 - 49"},
        {"name": "price", "type": "REAL", "role": "Target Variable (INR ₹)", "range": "1,105 - 123,071"},
        {"name": "booking_date", "type": "TEXT", "role": "Synthetic Date (Excluded)", "constant": "2026-11-14"},
        {"name": "journey_date", "type": "TEXT", "role": "Synthetic Date (Excluded)", "derived": "booking_date + days_left"},
        {"name": "day_of_week", "type": "TEXT", "role": "Synthetic Derived (Excluded)", "unique_values": 7},
        {"name": "month", "type": "TEXT", "role": "Synthetic Derived (Excluded)", "unique_values": 3},
        {"name": "route_distance", "type": "REAL", "role": "Numerical Feature (km)", "range": "267.9 - 1759.4"}
    ]

    return {
        "dataset_name": "Cleaned_Airfare_Dataset_With_Dates.csv",
        "total_records": total_rows,
        "total_columns": 16,
        "missing_values_count": 0,
        "duplicate_records_count": 0,
        "columns": columns_meta,
        "distributions": {
            "cities": city_dist,
            "airlines": airline_dist,
            "classes": class_dist
        }
    }


@app.get("/api/admin/dataset/preview", tags=["Administrator"])
def get_dataset_preview(limit: int = 25):
    """Return top rows from the airfare dataset."""
    conn = get_sqlite_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM flights LIMIT ?", (min(limit, 100),))
    rows = cursor.fetchall()
    data = [dict(r) for r in rows]
    conn.close()
    return {"preview": data, "count": len(data)}


@app.post("/api/admin/dataset/validate", tags=["Administrator"])
async def validate_dataset(file: Optional[UploadFile] = File(None)):
    """Validate a CSV schema against AIRFAREQ requirements without altering the active dataset."""
    expected_cols = [
        "airline", "flight", "source_city", "departure_time", "stops", "arrival_time",
        "destination_city", "class", "duration", "days_left", "price",
        "booking_date", "journey_date", "day_of_week", "month", "route_distance"
    ]

    try:
        if file is not None and file.filename:
            df_upload = pd.read_csv(file.file, nrows=500)
            fname = file.filename
        elif os.path.exists(CSV_PATH):
            df_upload = pd.read_csv(CSV_PATH, nrows=500)
            fname = "Cleaned_Airfare_Dataset_With_Dates.csv (Active Dataset)"
        else:
            raise HTTPException(status_code=400, detail="No CSV file provided and default dataset not found.")

        uploaded_cols = df_upload.columns.tolist()

        missing = [c for c in expected_cols if c not in uploaded_cols]
        extra = [c for c in uploaded_cols if c not in expected_cols]

        type_checks = []
        if "price" in uploaded_cols:
            is_num = pd.to_numeric(df_upload["price"], errors="coerce").notnull().all()
            type_checks.append({"column": "price", "valid": bool(is_num), "expected": "Numeric (INR)"})
        if "duration" in uploaded_cols:
            is_num = pd.to_numeric(df_upload["duration"], errors="coerce").notnull().all()
            type_checks.append({"column": "duration", "valid": bool(is_num), "expected": "Numeric (Hours)"})
        if "days_left" in uploaded_cols:
            is_num = pd.to_numeric(df_upload["days_left"], errors="coerce").notnull().all()
            type_checks.append({"column": "days_left", "valid": bool(is_num), "expected": "Integer (Days)"})

        null_counts = df_upload.isnull().sum().to_dict()
        passed = (len(missing) == 0) and all(tc["valid"] for tc in type_checks)

        record_activity_log(
            "CSV_VALIDATE",
            f"Validated CSV '{fname}': {'Passed' if passed else 'Failed'} (Missing cols: {len(missing)})"
        )

        return {
            "validation_passed": passed,
            "filename": fname,
            "rows_sampled": len(df_upload),
            "expected_columns_count": len(expected_cols),
            "matching_columns_count": len(expected_cols) - len(missing),
            "missing_columns": missing,
            "extra_columns": extra,
            "type_checks": type_checks,
            "null_counts": null_counts,
            "status_message": "CSV schema matches active model requirements perfectly." if passed else "Schema mismatch detected."
        }
    except Exception as e:
        logger.exception("CSV validation error: %s", e)
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {str(e)}")


@app.get("/api/admin/recommendations", tags=["Administrator"])
def get_admin_recommendations():
    """Return automated data engineering, model governance, and domain insights."""
    return {
        "recommendations": [
            {
                "category": "Synthetic Feature Caution",
                "level": "CRITICAL",
                "title": "Strict Exclusion of Synthetic Date Features",
                "description": (
                    "The journey_date and booking_date columns were synthetically synthesized from a fixed baseline "
                    "(2026-11-14) and days_left. They remain strictly excluded from model inference pipelines "
                    "to prevent artificial data leakage and false time-series assumptions."
                )
            },
            {
                "category": "Fleet Architecture",
                "level": "INFO",
                "title": "Cabin Class Market Segmentation",
                "description": (
                    "In the dataset, Business class is exclusively operated by full-service carriers (Air India & Vistara). "
                    "Budget carriers (IndiGo, SpiceJet, AirAsia, GO FIRST) operate 100% Economy seating. The Citizen and "
                    "Agent search modules accurately enforce this real-world operational pattern."
                )
            },
            {
                "category": "High-Cardinality Memorization",
                "level": "WARNING",
                "title": "Flight Number Feature Pruning",
                "description": (
                    "Flight code contains 1,561 unique codes. Including flight codes causes high memorization "
                    "and penalizes unseen flights. Relying on carrier, route distance, stops, and duration provides "
                    "a far more robust generalizable model (R² = 98.56%)."
                )
            },
            {
                "category": "Database Governance",
                "level": "OPTIMIZATION",
                "title": "PostgreSQL Integration Architecture",
                "description": (
                    "User searches and generated predictions are transactionally committed to PostgreSQL (prediction_searches "
                    "and prediction_results). Historical dataset analytics remain offloaded to indexed disk storage to maintain "
                    "low memory usage."
                )
            }
        ]
    }


@app.get("/api/admin/config", tags=["Administrator"])
def get_admin_config():
    """Retrieve runtime settings from SQLite."""
    conn = get_sqlite_db()
    cursor = conn.cursor()
    cursor.execute("SELECT key, value, description FROM system_config")
    rows = cursor.fetchall()
    configs = {r["key"]: {"value": r["value"], "description": r["description"]} for r in rows}
    conn.close()
    return {"configs": configs}


@app.post("/api/admin/config", tags=["Administrator"])
def update_admin_config(req: AdminConfigUpdateRequest):
    """Update runtime configuration settings."""
    conn = get_sqlite_db()
    cursor = conn.cursor()
    for k, v in req.configs.items():
        cursor.execute("UPDATE system_config SET value = ? WHERE key = ?", (str(v), k))
    conn.commit()
    conn.close()

    record_activity_log("CONFIG_UPDATE", f"Updated runtime settings: {list(req.configs.keys())}")
    return {"status": "success", "updated_keys": list(req.configs.keys())}


@app.get("/api/admin/logs", tags=["Administrator"])
def get_admin_logs(limit: int = 50, db: Session = Depends(get_db)):
    """Retrieve recent prediction searches from PostgreSQL and activity logs from SQLite."""
    conn = get_sqlite_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?", (limit,))
    acts = [dict(r) for r in cursor.fetchall()]
    conn.close()

    try:
        searches = (
            db.query(PredictionSearch)
            .order_by(PredictionSearch.id.desc())
            .limit(limit)
            .all()
        )
        pg_searches = [s.to_dict() for s in searches]
    except Exception as e:
        logger.warning("Failed to query PostgreSQL logs: %s", e)
        pg_searches = []

    return {"prediction_logs": pg_searches, "activity_logs": acts}


# -------------------------------------------------------------------------
# Airline Analyst Dashboard Endpoints (Dynamic Fast SQL Analytics)
# -------------------------------------------------------------------------

@app.get("/api/analytics/overview", tags=["Airline Analyst"])
def get_analytics_overview(
    source_city: Optional[str] = Query(None),
    destination_city: Optional[str] = Query(None),
    airline: Optional[str] = Query(None),
    class_type: Optional[str] = Query(None),
    stops: Optional[str] = Query(None)
):
    """
    Dynamic analytics endpoint for the Airline Analyst Dashboard.
    Strictly queries Cleaned_Airfare_Dataset_With_Dates.csv (via indexed SQLite).
    Computes KPIs, airline fare rankings, route pricing, stops distribution,
    duration intervals, and departure time slots with interactive filters.
    """
    conn = get_sqlite_db()
    cursor = conn.cursor()

    where_clauses = []
    params = []

    if source_city and source_city != "all":
        where_clauses.append("source_city = ?")
        params.append(source_city)
    if destination_city and destination_city != "all":
        where_clauses.append("destination_city = ?")
        params.append(destination_city)
    if airline and airline != "all":
        where_clauses.append("airline = ?")
        params.append(airline)
    if class_type and class_type != "all":
        where_clauses.append("class = ?")
        params.append(class_type.capitalize())
    if stops and stops != "all":
        where_clauses.append("stops = ?")
        params.append(stops)

    where_sql = ("WHERE " + " AND ".join(where_clauses)) if where_clauses else ""

    kpi_query = f"""
        SELECT 
            COUNT(*) as total_records,
            ROUND(AVG(price), 2) as avg_price,
            MIN(price) as min_price,
            MAX(price) as max_price,
            ROUND(AVG(duration), 2) as avg_duration,
            COUNT(DISTINCT source_city || destination_city) as unique_routes,
            COUNT(DISTINCT airline) as covered_airlines
        FROM flights
        {where_sql}
    """
    cursor.execute(kpi_query, params)
    kpi_row = cursor.fetchone()
    kpis = {
        "total_records": kpi_row["total_records"] or 0,
        "avg_price": kpi_row["avg_price"] or 0.0,
        "min_price": kpi_row["min_price"] or 0,
        "max_price": kpi_row["max_price"] or 0,
        "avg_duration": kpi_row["avg_duration"] or 0.0,
        "unique_routes": kpi_row["unique_routes"] or 0,
        "covered_airlines": kpi_row["covered_airlines"] or 0
    }

    airline_query = f"""
        SELECT 
            airline,
            ROUND(AVG(price), 2) as avg_price,
            MIN(price) as min_price,
            MAX(price) as max_price,
            COUNT(*) as record_count
        FROM flights
        {where_sql}
        GROUP BY airline
        ORDER BY avg_price DESC
    """
    cursor.execute(airline_query, params)
    airline_fares = [dict(r) for r in cursor.fetchall()]

    route_query = f"""
        SELECT 
            source_city || ' → ' || destination_city as route,
            ROUND(AVG(price), 2) as avg_price,
            MIN(price) as min_price,
            MAX(price) as max_price,
            COUNT(*) as count
        FROM flights
        {where_sql}
        GROUP BY source_city, destination_city
        ORDER BY avg_price DESC
        LIMIT 10
    """
    cursor.execute(route_query, params)
    route_fares = [dict(r) for r in cursor.fetchall()]

    class_query = f"""
        SELECT 
            class,
            ROUND(AVG(price), 2) as avg_price,
            COUNT(*) as count
        FROM flights
        {where_sql}
        GROUP BY class
    """
    cursor.execute(class_query, params)
    class_dist = [dict(r) for r in cursor.fetchall()]

    stops_query = f"""
        SELECT 
            stops,
            ROUND(AVG(price), 2) as avg_price,
            COUNT(*) as count
        FROM flights
        {where_sql}
        GROUP BY stops
        ORDER BY 
            CASE stops
                WHEN 'zero' THEN 1
                WHEN 'one' THEN 2
                ELSE 3
            END
    """
    cursor.execute(stops_query, params)
    stops_dist = [dict(r) for r in cursor.fetchall()]

    duration_query = f"""
        SELECT 
            CASE 
                WHEN duration < 3 THEN '< 3 hrs'
                WHEN duration BETWEEN 3 AND 6 THEN '3 - 6 hrs'
                WHEN duration BETWEEN 6 AND 12 THEN '6 - 12 hrs'
                WHEN duration BETWEEN 12 AND 18 THEN '12 - 18 hrs'
                ELSE '18+ hrs'
            END as duration_bin,
            ROUND(AVG(price), 2) as avg_price,
            COUNT(*) as count
        FROM flights
        {where_sql}
        GROUP BY duration_bin
        ORDER BY avg_price ASC
    """
    cursor.execute(duration_query, params)
    duration_dist = [dict(r) for r in cursor.fetchall()]

    dep_query = f"""
        SELECT 
            departure_time,
            ROUND(AVG(price), 2) as avg_price,
            COUNT(*) as count
        FROM flights
        {where_sql}
        GROUP BY departure_time
        ORDER BY 
            CASE departure_time
                WHEN 'Early_Morning' THEN 1
                WHEN 'Morning' THEN 2
                WHEN 'Afternoon' THEN 3
                WHEN 'Evening' THEN 4
                WHEN 'Night' THEN 5
                ELSE 6
            END
    """
    cursor.execute(dep_query, params)
    departure_dist = [dict(r) for r in cursor.fetchall()]

    conn.close()

    return {
        "status": "success",
        "filters_applied": {
            "source_city": source_city or "all",
            "destination_city": destination_city or "all",
            "airline": airline or "all",
            "class_type": class_type or "all",
            "stops": stops or "all"
        },
        "kpis": kpis,
        "airline_fares": airline_fares,
        "route_fares": route_fares,
        "class_distribution": class_dist,
        "stops_distribution": stops_dist,
        "duration_distribution": duration_dist,
        "departure_time_distribution": departure_dist
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    logger.info("Launching AIRFAREQ on host 0.0.0.0, port %d", port)
    uvicorn.run("main:app", host="0.0.0.0", port=port, workers=1)
