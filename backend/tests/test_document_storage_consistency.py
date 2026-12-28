"""Focused document storage and transaction consistency coverage."""

import io
import os
import tempfile
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from app import client_submissions as routes
from app.services.document_extraction_service import DocumentProcessingError, extract_text


class FakeDatabase:
    def __init__(self, count=0, row=None, commit_error=None):
        self.count = count
        self.row = row
        self.commit_error = commit_error
        self.added = None
        self.deleted = None
        self.rollback_count = 0

    def scalar(self, _statement):
        return self.count if self.row is None else self.row

    def add(self, row):
        self.added = row

    def delete(self, row):
        self.deleted = row

    def commit(self):
        if self.commit_error:
            raise self.commit_error

    def rollback(self):
        self.rollback_count += 1

    def refresh(self, _row):
        return None


def upload_file(name: str, payload: bytes, content_type: str = "text/plain") -> UploadFile:
    return UploadFile(file=io.BytesIO(payload), filename=name, headers=Headers({"content-type": content_type}))


class DocumentStorageConsistencyTests(unittest.TestCase):
    def setUp(self):
        self.project_id = uuid.uuid4()
        self.submission_id = uuid.uuid4()
        self.user = SimpleNamespace(id=uuid.uuid4())
        self.submission = SimpleNamespace(id=self.submission_id, status="DRAFT")

    def test_upload_persists_file_and_row(self):
        with tempfile.TemporaryDirectory() as storage:
            db = FakeDatabase()
            with patch.dict(os.environ, {"ARVES_DOCUMENT_STORAGE_DIR": storage}), patch.object(routes, "get_submission_for_client", return_value=self.submission):
                row = routes.upload_client_submission_document(self.project_id, self.submission_id, upload_file("requirements.txt", b"Business problem: reduce manual work."), self.user, db)
            target = Path(storage) / row.stored_filename
            self.assertTrue(target.is_file())
            self.assertEqual(target.read_bytes(), b"Business problem: reduce manual work.")
            self.assertEqual(db.added.stored_filename, row.stored_filename)

    def test_upload_commit_failure_removes_new_file(self):
        with tempfile.TemporaryDirectory() as storage:
            db = FakeDatabase(commit_error=RuntimeError("synthetic database failure"))
            with patch.dict(os.environ, {"ARVES_DOCUMENT_STORAGE_DIR": storage}), patch.object(routes, "get_submission_for_client", return_value=self.submission):
                with self.assertRaises(HTTPException) as error:
                    routes.upload_client_submission_document(self.project_id, self.submission_id, upload_file("requirements.txt", b"valid text"), self.user, db)
            self.assertEqual(error.exception.status_code, 500)
            self.assertEqual(list(Path(storage).rglob("*")), [])
            self.assertGreaterEqual(db.rollback_count, 1)

    def test_delete_commit_failure_restores_file(self):
        with tempfile.TemporaryDirectory() as storage:
            relative = f"{self.project_id}/{self.submission_id}/stored.txt"
            target = Path(storage) / relative
            target.parent.mkdir(parents=True)
            target.write_text("keep me", encoding="utf-8")
            row = SimpleNamespace(id=uuid.uuid4(), submission_id=self.submission_id, client_user_id=self.user.id, stored_filename=relative)
            db = FakeDatabase(row=row, commit_error=RuntimeError("synthetic database failure"))
            with patch.dict(os.environ, {"ARVES_DOCUMENT_STORAGE_DIR": storage}), patch.object(routes, "get_submission_for_client", return_value=self.submission):
                with self.assertRaises(HTTPException) as error:
                    routes.delete_client_submission_document(self.project_id, self.submission_id, row.id, self.user, db)
            self.assertEqual(error.exception.status_code, 500)
            self.assertEqual(target.read_text(encoding="utf-8"), "keep me")
            self.assertEqual(list(Path(storage).rglob("*.deleting")), [])

    def test_extracted_text_over_limit_is_rejected_not_truncated(self):
        with patch("app.services.document_extraction_service.MAX_TEXT_LENGTH", 4):
            with self.assertRaisesRegex(DocumentProcessingError, "4-character limit"):
                extract_text(b"12345", ".txt")


if __name__ == "__main__":
    unittest.main()
