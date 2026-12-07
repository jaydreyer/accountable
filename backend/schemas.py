"""Pydantic models for requests and responses, with the examples the OpenAPI document shows."""

import re
from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
)

StageId = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
ContactStatus = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email"]
AnyActivityType = Literal["note", "call", "email", "stage_change"]

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _blank_to_none(value):
    if isinstance(value, str) and value.strip() == "":
        return None
    return value


def _check_email(value: str | None) -> str | None:
    if value is not None and not _EMAIL.match(value):
        raise ValueError("Enter a valid email address")
    return value


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Text = Annotated[
    Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None,
    BeforeValidator(_blank_to_none),
]
LongText = Annotated[
    Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)] | None,
    BeforeValidator(_blank_to_none),
]
Email = Annotated[
    Annotated[str, StringConstraints(strip_whitespace=True, max_length=254), AfterValidator(_check_email)] | None,
    BeforeValidator(_blank_to_none),
]
Description = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
UtcDateTime = Annotated[datetime, AfterValidator(_utc)]
Probability = Annotated[int, Field(ge=0, le=100, description="Probability of close, 0–100.")]


class Money(BaseModel):
    """An amount of money in cents. Only US dollars are accepted."""

    amount: int = Field(ge=0, description="The amount in cents.", examples=[4820000])
    currency: Literal["USD"] = Field("USD", description="Always `USD`.")

    model_config = ConfigDict(json_schema_extra={"examples": [{"amount": 4820000, "currency": "USD"}]})


class PaginationInfo(BaseModel):
    next_cursor: str | None = Field(description="Pass as `cursor` to get the next page; null on the last page.")
    has_more: bool


class ErrorDetail(BaseModel):
    field: str
    issue: str


class ErrorBody(BaseModel):
    code: str = Field(description="`validation_failed`, `not_found`, `contact_in_use`, `activity_read_only` or `internal_error`.")
    message: str
    details: list[ErrorDetail] = []
    request_id: str


class ErrorResponse(BaseModel):
    error: ErrorBody

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "error": {
                        "code": "validation_failed",
                        "message": "Name is required",
                        "details": [{"field": "name", "issue": "Name is required"}],
                        "request_id": "req_4k2m9q7x1a",
                    }
                }
            ]
        }
    )


# ---------- Stages ----------

class StageOut(BaseModel):
    id: StageId
    label: str
    default_probability: int
    is_open: bool


class StageList(BaseModel):
    data: list[StageOut]

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "data": [
                        {"id": "new", "label": "New", "default_probability": 10, "is_open": True},
                        {"id": "won", "label": "Won", "default_probability": 100, "is_open": False},
                    ]
                }
            ]
        }
    )


# ---------- Organizations ----------

ORG_EXAMPLE = {
    "id": "org_8f2k3m9q1z",
    "name": "Northwind Logistics",
    "website": "https://northwind.example",
    "industry": "Logistics",
    "notes": "Prefers calls on Tuesdays.",
    "contact_count": 4,
    "deal_count": 3,
    "open_deal_count": 2,
    "open_value": {"amount": 9900000, "currency": "USD"},
    "created_at": "2026-03-14T15:30:00Z",
    "updated_at": "2026-03-14T15:30:00Z",
}


class OrganizationCreate(BaseModel):
    name: Name
    website: Text = None
    industry: Text = None
    notes: LongText = None

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"name": "Northwind Logistics", "website": "https://northwind.example", "industry": "Logistics"}
            ]
        }
    )


class OrganizationUpdate(BaseModel):
    name: Name | None = None
    website: Text = None
    industry: Text = None
    notes: LongText = None

    model_config = ConfigDict(json_schema_extra={"examples": [{"notes": "Prefers calls on Tuesdays."}]})


class Organization(BaseModel):
    id: str
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    deal_count: int
    open_deal_count: int
    open_value: Money
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = ConfigDict(json_schema_extra={"examples": [ORG_EXAMPLE]})


class OrganizationPage(BaseModel):
    data: list[Organization]
    pagination: PaginationInfo

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"data": [ORG_EXAMPLE], "pagination": {"next_cursor": None, "has_more": False}}]}
    )


# ---------- Contacts ----------

CONTACT_EXAMPLE = {
    "id": "con_3m9q1z8f2k",
    "first_name": "Marcus",
    "last_name": "Reed",
    "full_name": "Marcus Reed",
    "email": "marcus.reed@northwind.example",
    "phone": "+1 555 010 2231",
    "job_title": "Head of Operations",
    "organization_id": "org_8f2k3m9q1z",
    "organization_name": "Northwind Logistics",
    "status": "customer",
    "created_at": "2026-03-14T15:30:00Z",
    "updated_at": "2026-03-14T15:30:00Z",
}


class ContactCreate(BaseModel):
    first_name: Name
    last_name: Name
    email: Email = None
    phone: Text = None
    job_title: Text = None
    organization_id: str = Field(min_length=1)
    status: ContactStatus = "lead"

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "first_name": "Marcus",
                    "last_name": "Reed",
                    "email": "marcus.reed@northwind.example",
                    "organization_id": "org_8f2k3m9q1z",
                    "status": "lead",
                }
            ]
        }
    )


class ContactUpdate(BaseModel):
    first_name: Name | None = None
    last_name: Name | None = None
    email: Email = None
    phone: Text = None
    job_title: Text = None
    organization_id: str | None = Field(None, min_length=1)
    status: ContactStatus | None = None

    model_config = ConfigDict(json_schema_extra={"examples": [{"status": "customer"}]})


class Contact(BaseModel):
    id: str
    first_name: str
    last_name: str
    full_name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: str
    organization_name: str
    status: ContactStatus
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = ConfigDict(json_schema_extra={"examples": [CONTACT_EXAMPLE]})


class ContactPage(BaseModel):
    data: list[Contact]
    pagination: PaginationInfo

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"data": [CONTACT_EXAMPLE], "pagination": {"next_cursor": None, "has_more": False}}]}
    )


# ---------- Deals ----------

DEAL_EXAMPLE = {
    "id": "deal_9q1z8f2k3m",
    "name": "Carrier portal",
    "organization_id": "org_8f2k3m9q1z",
    "organization_name": "Northwind Logistics",
    "main_contact_id": "con_3m9q1z8f2k",
    "main_contact_name": "Marcus Reed",
    "main_contact_in_organization": True,
    "stage": "negotiation",
    "value": {"amount": 5200000, "currency": "USD"},
    "probability": 75,
    "expected_revenue": {"amount": 3900000, "currency": "USD"},
    "close_date": "2027-01-09",
    "position": 2.0,
    "stage_changed_at": "2026-12-04T11:12:00Z",
    "created_at": "2026-10-02T09:00:00Z",
    "updated_at": "2026-12-04T11:12:00Z",
}


class DealCreate(BaseModel):
    name: Name
    organization_id: str = Field(min_length=1)
    main_contact_id: str = Field(min_length=1, description="Must belong to the deal's organization (S7).")
    stage: StageId = "new"
    value: Money
    probability: Probability | None = Field(None, description="Leave out to use the stage's usual probability (S2).")
    close_date: date

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "name": "Carrier portal",
                    "organization_id": "org_8f2k3m9q1z",
                    "main_contact_id": "con_3m9q1z8f2k",
                    "stage": "qualified",
                    "value": {"amount": 5200000, "currency": "USD"},
                    "close_date": "2027-01-09",
                }
            ]
        }
    )


class DealUpdate(BaseModel):
    name: Name | None = None
    organization_id: str | None = Field(None, min_length=1)
    main_contact_id: str | None = Field(None, min_length=1)
    stage: StageId | None = None
    value: Money | None = None
    probability: Probability | None = None
    close_date: date | None = None
    position: float | None = Field(
        None, description="Order within an open stage's column. Ignored when the deal is Won or Lost."
    )

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"stage": "negotiation", "position": 1.5}, {"probability": 60}]}
    )


class Deal(BaseModel):
    id: str
    name: str
    organization_id: str
    organization_name: str
    main_contact_id: str
    main_contact_name: str
    main_contact_in_organization: bool = Field(
        description="False when the main contact has since moved to another organization (S7)."
    )
    stage: StageId
    value: Money
    probability: int
    expected_revenue: Money
    close_date: date
    position: float
    stage_changed_at: UtcDateTime | None
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = ConfigDict(json_schema_extra={"examples": [DEAL_EXAMPLE]})


class DealPage(BaseModel):
    data: list[Deal]
    pagination: PaginationInfo

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"data": [DEAL_EXAMPLE], "pagination": {"next_cursor": None, "has_more": False}}]}
    )


# ---------- Activities ----------

ACTIVITY_EXAMPLE = {
    "id": "act_1z8f2k3m9q",
    "type": "call",
    "contact_id": "con_3m9q1z8f2k",
    "contact_name": "Marcus Reed",
    "deal_id": "deal_9q1z8f2k3m",
    "deal_name": "Carrier portal",
    "description": "Call about rollout dates",
    "occurred_at": "2026-12-05T15:40:00Z",
    "follow_up_date": "2026-12-08",
    "is_follow_up_done": False,
    "from_stage": None,
    "to_stage": None,
    "created_at": "2026-12-05T15:40:00Z",
    "updated_at": "2026-12-05T15:40:00Z",
}


class ActivityCreate(BaseModel):
    type: ActivityType
    contact_id: str | None = None
    deal_id: str | None = Field(None, description="When set without `contact_id`, the deal's main contact is used (A2).")
    description: Description
    occurred_at: UtcDateTime | None = Field(None, description="Defaults to now.")
    follow_up_date: date | None = None
    is_follow_up_done: bool = False

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "type": "call",
                    "deal_id": "deal_9q1z8f2k3m",
                    "description": "Call about rollout dates",
                    "follow_up_date": "2026-12-08",
                }
            ]
        }
    )


class ActivityUpdate(BaseModel):
    type: ActivityType | None = None
    description: Description | None = None
    occurred_at: UtcDateTime | None = None
    follow_up_date: date | None = None
    is_follow_up_done: bool | None = None

    model_config = ConfigDict(json_schema_extra={"examples": [{"is_follow_up_done": True}]})


class Activity(BaseModel):
    id: str
    type: AnyActivityType
    contact_id: str | None
    contact_name: str | None
    deal_id: str | None
    deal_name: str | None
    description: str
    occurred_at: UtcDateTime
    follow_up_date: date | None
    is_follow_up_done: bool
    from_stage: StageId | None
    to_stage: StageId | None
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = ConfigDict(json_schema_extra={"examples": [ACTIVITY_EXAMPLE]})


class ActivityPage(BaseModel):
    data: list[Activity]
    pagination: PaginationInfo

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"data": [ACTIVITY_EXAMPLE], "pagination": {"next_cursor": None, "has_more": False}}]}
    )


# ---------- Deletion previews ----------

class DealRef(BaseModel):
    id: str
    name: str


class DeletionCounts(BaseModel):
    contacts: int = 0
    deals: int = 0
    activities: int = Field(0, description="Activities the delete removes.")
    activities_kept_on_deals: int = Field(0, description="For a contact: activities that stay on their deals (D2).")


class DeletionPreview(BaseModel):
    record_type: Literal["organization", "contact", "deal"]
    record_id: str
    name: str
    can_delete: bool
    counts: DeletionCounts
    blocking_deals: list[DealRef] = Field(
        description="For a contact: the deals it is the main contact of. The delete is refused until they change."
    )

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "record_type": "organization",
                    "record_id": "org_8f2k3m9q1z",
                    "name": "Northwind Logistics",
                    "can_delete": True,
                    "counts": {"contacts": 4, "deals": 3, "activities": 27, "activities_kept_on_deals": 0},
                    "blocking_deals": [],
                }
            ]
        }
    )


# ---------- Dashboard ----------

class OpenPipeline(BaseModel):
    value: Money
    count: int


class MonthFigures(BaseModel):
    month: str = Field(description="`YYYY-MM`.")
    revenue_won: Money
    won_count: int
    lost_count: int


class FunnelStage(BaseModel):
    stage: StageId
    deal_count: int
    value: Money
    carried_pct: float | None = Field(description="Value as a percentage of the stage before; null for New.")


class StageFigures(BaseModel):
    stage: StageId
    deal_count: int
    value: Money
    expected_revenue: Money


class PipelineTotal(BaseModel):
    deal_count: int
    value: Money
    expected_revenue: Money


class PipelineByStage(BaseModel):
    stages: list[StageFigures]
    total: PipelineTotal


class DashboardMetrics(BaseModel):
    today: date
    open_pipeline: OpenPipeline
    expected_revenue: Money
    revenue_won_this_month: Money
    revenue_won_last_month: Money
    revenue_change_pct: float | None = Field(description="Change from last month; null when last month was zero.")
    deals_won_this_month: int
    win_rate_90_days: float | None = Field(description="Won ÷ (won + lost) by close date over 90 days; null if none closed.")
    months: list[MonthFigures]
    funnel: list[FunnelStage]
    pipeline_by_stage: PipelineByStage
    recent_activities: list[Activity]

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "today": "2026-12-06",
                    "open_pipeline": {"value": {"amount": 146000000, "currency": "USD"}, "count": 17},
                    "expected_revenue": {"amount": 63400000, "currency": "USD"},
                    "revenue_won_this_month": {"amount": 11800000, "currency": "USD"},
                    "revenue_won_last_month": {"amount": 19300000, "currency": "USD"},
                    "revenue_change_pct": -38.9,
                    "deals_won_this_month": 1,
                    "win_rate_90_days": 66.7,
                    "months": [
                        {"month": "2026-12", "revenue_won": {"amount": 11800000, "currency": "USD"}, "won_count": 1, "lost_count": 0}
                    ],
                    "funnel": [
                        {"stage": "new", "deal_count": 35, "value": {"amount": 342000000, "currency": "USD"}, "carried_pct": None}
                    ],
                    "pipeline_by_stage": {
                        "stages": [
                            {
                                "stage": "new",
                                "deal_count": 5,
                                "value": {"amount": 24400000, "currency": "USD"},
                                "expected_revenue": {"amount": 2440000, "currency": "USD"},
                            }
                        ],
                        "total": {
                            "deal_count": 17,
                            "value": {"amount": 146000000, "currency": "USD"},
                            "expected_revenue": {"amount": 63400000, "currency": "USD"},
                        },
                    },
                    "recent_activities": [ACTIVITY_EXAMPLE],
                }
            ]
        }
    )
