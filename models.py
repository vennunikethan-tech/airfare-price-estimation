"""
AIRFAREQ — SQLAlchemy ORM Models
================================
Defines ORM mappings that strictly match the existing PostgreSQL tables
in the public schema:
  1. prediction_searches
  2. prediction_results
"""

from datetime import datetime
from sqlalchemy import Column, BigInteger, String, Date, DateTime, Numeric, ForeignKey
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class PredictionSearch(Base):
    """
    Maps to existing 'prediction_searches' table.
    Stores user input parameters for each flight fare search.
    """
    __tablename__ = "prediction_searches"

    id = Column(BigInteger, primary_key=True, index=True)
    departure_date = Column(Date, nullable=False)
    source_city = Column(String(100), nullable=False)
    destination_city = Column(String(100), nullable=False)
    travel_class = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # One-to-many relationship with prediction results
    results = relationship(
        "PredictionResult",
        back_populates="search",
        cascade="all, delete-orphan",
        order_by="PredictionResult.predicted_fare.asc()"
    )

    def to_dict(self):
        """Serialize search record and its associated prediction results."""
        return {
            "id": self.id,
            "departure_date": self.departure_date.isoformat() if self.departure_date else None,
            "source_city": self.source_city,
            "destination_city": self.destination_city,
            "travel_class": self.travel_class,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "results_count": len(self.results) if self.results else 0,
            "cheapest_fare": float(self.results[0].predicted_fare) if self.results else None,
            "cheapest_airline": self.results[0].airline if self.results else None,
            "results": [r.to_dict() for r in self.results] if self.results else []
        }


class PredictionResult(Base):
    """
    Maps to existing 'prediction_results' table.
    Stores model-generated predictions for each flight option generated under a search.
    """
    __tablename__ = "prediction_results"

    id = Column(BigInteger, primary_key=True, index=True)
    search_id = Column(
        BigInteger,
        ForeignKey("prediction_searches.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    airline = Column(String(100), nullable=False)
    predicted_fare = Column(Numeric(12, 2), nullable=False)
    departure_time = Column(String(50), nullable=True)
    arrival_time = Column(String(50), nullable=True)
    stops = Column(String(50), nullable=True)
    duration = Column(Numeric(8, 2), nullable=True)

    # Relationship back to parent search
    search = relationship("PredictionSearch", back_populates="results")

    def to_dict(self):
        """Serialize individual prediction result."""
        dur = float(self.duration) if self.duration is not None else 0.0
        dur_h = int(dur)
        dur_m = int(round((dur - dur_h) * 60))
        return {
            "id": self.id,
            "search_id": self.search_id,
            "airline": self.airline,
            "predicted_fare": float(self.predicted_fare),
            "departure_time": self.departure_time,
            "arrival_time": self.arrival_time,
            "stops": self.stops,
            "duration": dur,
            "duration_formatted": f"{dur_h}h {dur_m}m"
        }
