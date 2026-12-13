import uuid

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.schemas.notification import NotificationCreate


class NotificationNotFoundError(ValueError):
    pass


def create_notification(
    db: Session,
    recipient_id: uuid.UUID,
    notification_data: NotificationCreate
) -> Notification:
    notification = Notification(
        user_id=recipient_id,
        **notification_data.model_dump()
    )
    db.add(notification)
    return notification


def list_notifications(
    db: Session,
    recipient_id: uuid.UUID
) -> list[Notification]:
    statement = (
        select(Notification)
        .where(Notification.user_id == recipient_id)
        .order_by(Notification.created_at.desc())
    )
    return list(db.scalars(statement).all())


def get_unread_count(db: Session, recipient_id: uuid.UUID) -> int:
    statement = select(func.count(Notification.id)).where(
        Notification.user_id == recipient_id,
        Notification.is_read.is_(False)
    )
    return int(db.scalar(statement) or 0)


def get_owned_notification(
    db: Session,
    notification_id: uuid.UUID,
    recipient_id: uuid.UUID
) -> Notification:
    statement = select(Notification).where(
        Notification.id == notification_id,
        Notification.user_id == recipient_id
    )
    notification = db.scalar(statement)
    if not notification:
        raise NotificationNotFoundError("Notification not found")
    return notification


def mark_notification_read(notification: Notification, db: Session) -> Notification:
    notification.is_read = True
    try:
        db.commit()
        db.refresh(notification)
        return notification
    except Exception:
        db.rollback()
        raise


def mark_all_notifications_read(db: Session, recipient_id: uuid.UUID) -> int:
    statement = (
        update(Notification)
        .where(
            Notification.user_id == recipient_id,
            Notification.is_read.is_(False)
        )
        .values(is_read=True)
    )
    try:
        result = db.execute(statement)
        db.commit()
        return int(result.rowcount or 0)
    except Exception:
        db.rollback()
        raise


def delete_notification(notification: Notification, db: Session) -> None:
    try:
        db.delete(notification)
        db.commit()
    except Exception:
        db.rollback()
        raise
