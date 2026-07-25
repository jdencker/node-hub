from pydantic import BaseModel


class ScheduledInterval(BaseModel):
    job_id: str
    interval_minutes: float


class ScheduledIntervalsResponse(BaseModel):
    results: list[ScheduledInterval]
