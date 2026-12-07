
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="PetroSense AI",
    description="AI-powered industrial monitoring and energy intelligence platform",
    version="1.0.0"
)

# Allow the local React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {
        "status": "success",
        "message": "PetroSense AI backend is running!"
    }

@app.get("/health")
def health_check():
    return {
        "status": "ok"
    }
