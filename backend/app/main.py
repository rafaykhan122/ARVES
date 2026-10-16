from fastapi import FastAPI

app = FastAPI(
    title="ARVES API",
    description="Backend API for the AI-Assisted Software Generation and Validation System",
    version="0.1.0",
)


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": "ARVES API",
    }