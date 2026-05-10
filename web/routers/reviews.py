from fastapi import APIRouter, HTTPException

from DAO.DAO import ReviewSessionDAO
from models.pydantic.scheme import ReviewCanvasSaveModel, ReviewSessionCreateModel
from utils.common import generate_resp

router = APIRouter(
    prefix='/api/reviews',
    tags=['reviews']
)


@router.get('')
def list_reviews():
    reviews = ReviewSessionDAO.select(order={'create_time': 'desc'})
    return generate_resp(data=[review.to_dict() for review in reviews])


@router.post('')
def create_review(data: ReviewSessionCreateModel):
    review = ReviewSessionDAO.create_review(
        name=data.name,
        review_start_time=data.review_start_time,
        description=data.description,
    )
    return generate_resp(data=review, message='review created')


@router.get('/{review_id}')
def get_review(review_id: int):
    review = ReviewSessionDAO.get_review_detail(review_id)
    if not review:
        raise HTTPException(status_code=404, detail='review not found')
    return generate_resp(data=review)


@router.put('/{review_id}/canvas')
def save_review_canvas(review_id: int, data: ReviewCanvasSaveModel):
    review = ReviewSessionDAO.save_canvas(
        review_id=review_id,
        viewport=data.viewport,
        nodes=[item.dict() for item in data.nodes],
        edges=[item.dict() for item in data.edges],
        table_cells=[item.dict() for item in data.table_cells],
    )
    if not review:
        raise HTTPException(status_code=404, detail='review not found')
    return generate_resp(data=review, message='canvas saved')
