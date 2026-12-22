import os
import io
import unittest
from unittest.mock import patch

from docx import Document

from app.services.document_extraction_service import DocumentProcessingError, _validated_fields, analyze_intake_text, extract_text, validate_upload


class DocumentExtractionTests(unittest.TestCase):
    def test_txt_validation_and_extraction(self):
        payload = "Business problem: reduce manual work.\n\nObjectives: improve visibility.".encode()
        suffix = validate_upload("requirements.txt", "text/plain", payload)
        self.assertEqual(suffix, ".txt")
        self.assertIn("Business problem", extract_text(payload, suffix))

    def test_rejects_unsupported_and_oversized_documents(self):
        with self.assertRaises(DocumentProcessingError):
            validate_upload("requirements.exe", "application/octet-stream", b"content")
        with patch("app.services.document_extraction_service.MAX_FILE_SIZE", 3):
            with self.assertRaises(DocumentProcessingError):
                validate_upload("requirements.txt", "text/plain", b"four")

    def test_docx_text_is_extracted(self):
        output = io.BytesIO()
        document = Document()
        document.add_paragraph("Project objectives: reduce processing time.")
        document.save(output)
        payload = output.getvalue()
        suffix = validate_upload("requirements.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", payload)
        self.assertIn("Project objectives", extract_text(payload, suffix))

    def test_empty_and_invalid_pdf_are_rejected(self):
        with self.assertRaises(DocumentProcessingError):
            validate_upload("requirements.pdf", "application/pdf", b"")
        with self.assertRaises(DocumentProcessingError):
            validate_upload("requirements.pdf", "application/pdf", b"not a pdf")

    def test_ai_unavailable_does_not_fabricate_fields(self):
        with patch.dict(os.environ, {"ARVES_AI_PROVIDER": "", "OPENAI_API_KEY": ""}, clear=False):
            fields, missing, status = analyze_intake_text("Some unstructured requirements text")
        self.assertEqual(fields, {})
        self.assertEqual(status, "AI_UNAVAILABLE")
        self.assertIn("business_problem", missing)

    def test_structured_fields_ignore_unknown_and_non_string_values(self):
        self.assertEqual(_validated_fields({"business_problem": "Explicit fact", "unknown": "ignore", "target_users": 4}), {"business_problem": "Explicit fact"})
