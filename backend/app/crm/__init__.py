"""The CRM router, combining each feature module's router."""

from fastapi import APIRouter

from backend.app.crm import activities, contacts, dashboard, deals, organizations, search

router = APIRouter()
router.include_router(organizations.router)
router.include_router(contacts.router)
router.include_router(deals.router)
router.include_router(activities.router)
router.include_router(search.router)
router.include_router(dashboard.router)
