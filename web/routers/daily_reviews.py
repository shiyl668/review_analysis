from datetime import date
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from DAO.DAO import DailyReviewDAO
from models.pydantic.scheme import DailyReviewPayloadModel, DailyReviewUpdateModel
from utils.common import generate_resp

router = APIRouter(
    prefix='/api/daily-reviews',
    tags=['daily-reviews']
)


@router.get('')
def list_daily_reviews(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
):
    reviews = DailyReviewDAO.list_daily_reviews(start_date=start_date, end_date=end_date)
    return generate_resp(data=reviews)


@router.get('/timeline')
def daily_review_timeline(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
):
    reviews = DailyReviewDAO.list_daily_reviews_chronological(start_date=start_date, end_date=end_date)
    return generate_resp(data=reviews)


@router.post('')
def create_daily_review(data: DailyReviewPayloadModel):
    review = DailyReviewDAO.create_daily_review(data.dict())
    return generate_resp(data=review, message='daily review created')


@router.get('/{daily_review_id}')
def get_daily_review(daily_review_id: int):
    review = DailyReviewDAO.get_daily_review(daily_review_id)
    if not review:
        raise HTTPException(status_code=404, detail='daily review not found')
    return generate_resp(data=review)


@router.put('/{daily_review_id}')
def update_daily_review(daily_review_id: int, data: DailyReviewUpdateModel):
    review = DailyReviewDAO.update_daily_review(daily_review_id, data.dict(exclude_unset=True))
    if not review:
        raise HTTPException(status_code=404, detail='daily review not found')
    return generate_resp(data=review, message='daily review saved')
