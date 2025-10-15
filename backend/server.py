from fastapi import FastAPI, HTTPException, Request, Response, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta, timezone
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
import os
from dotenv import load_dotenv
import base64
import httpx
from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.llm.openai.image_generation import OpenAIImageGeneration

load_dotenv()

app = FastAPI()

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB setup
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
client = AsyncIOMotorClient(MONGO_URL)
db = client.story_app

# Collections
stories_collection = db.stories
users_collection = db.users
sessions_collection = db.sessions

# Get Emergent LLM Key
EMERGENT_LLM_KEY = os.getenv("EMERGENT_LLM_KEY", "")

# Pydantic models
class GenerateStoryRequest(BaseModel):
    category: str
    prompt: str
    device_id: str

class GenerateImageRequest(BaseModel):
    story_text: str
    device_id: str

class SaveStoryRequest(BaseModel):
    device_id: str
    title: str
    content: str
    image_base64: str
    category: str

class StoryResponse(BaseModel):
    id: str
    title: str
    content: str
    image_base64: str
    category: str
    created_at: str

# Categories
CATEGORIES = [
    {"id": "adventure", "name": "Macera", "emoji": "🗺️"},
    {"id": "romance", "name": "Romantik", "emoji": "💕"},
    {"id": "scifi", "name": "Bilim Kurgu", "emoji": "🚀"},
    {"id": "horror", "name": "Korku", "emoji": "👻"},
    {"id": "fantasy", "name": "Fantastik", "emoji": "🧙"},
    {"id": "mystery", "name": "Gizem", "emoji": "🔍"},
]

@app.get("/")
async def root():
    return {"message": "AI Story Creator API"}

@app.get("/api/categories")
async def get_categories():
    return {"categories": CATEGORIES}

@app.post("/api/stories/generate")
async def generate_story(request: GenerateStoryRequest):
    try:
        # Check user limits
        user = await users_collection.find_one({"device_id": request.device_id})
        
        if not user:
            # Create new user
            user = {
                "device_id": request.device_id,
                "daily_count": 0,
                "is_premium": False,
                "last_reset": datetime.utcnow()
            }
            await users_collection.insert_one(user)
        
        # Reset daily count if needed
        if user.get("last_reset") and datetime.utcnow() - user["last_reset"] > timedelta(days=1):
            await users_collection.update_one(
                {"device_id": request.device_id},
                {"$set": {"daily_count": 0, "last_reset": datetime.utcnow()}}
            )
            user["daily_count"] = 0
        
        # Check limits (5 for free users)
        if not user.get("is_premium", False) and user.get("daily_count", 0) >= 5:
            raise HTTPException(
                status_code=429,
                detail="Günlük limit aşıldı! Premium üyelik ile sınırsız hikaye oluşturun."
            )
        
        # Generate story using AI
        category_name = next((cat["name"] for cat in CATEGORIES if cat["id"] == request.category), "Genel")
        
        system_message = f"Sen yaratıcı bir hikaye yazarısın. {category_name} kategorisinde etkileyici, orijinal ve ilgi çekici hikayeler yazıyorsun. Hikayen maksimum 300 kelime olmalı."
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"story_{request.device_id}_{datetime.utcnow().timestamp()}",
            system_message=system_message
        ).with_model("openai", "gpt-4o-mini")
        
        user_message = UserMessage(
            text=f"Konu: {request.prompt}\n\nBu konuda {category_name} kategorisinde 250-300 kelimelik etkileyici bir hikaye yaz. Hikayen başlangıç, gelişme ve sonuç içermeli."
        )
        
        story_text = await chat.send_message(user_message)
        
        # Generate a title
        title_chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"title_{request.device_id}_{datetime.utcnow().timestamp()}",
            system_message="Sen hikaye başlıkları oluşturan bir yapay zekasın. Kısa, etkileyici ve ilgi çekici başlıklar üretiyorsun."
        ).with_model("openai", "gpt-4o-mini")
        
        title_message = UserMessage(
            text=f"Bu hikaye için kısa (max 5 kelime) ve etkileyici bir başlık oluştur:\n\n{story_text[:200]}..."
        )
        
        title = await title_chat.send_message(title_message)
        
        # Update user count
        await users_collection.update_one(
            {"device_id": request.device_id},
            {"$inc": {"daily_count": 1}}
        )
        
        return {
            "success": True,
            "title": title.strip(),
            "story": story_text.strip(),
            "remaining_stories": 4 - user.get("daily_count", 0) if not user.get("is_premium", False) else -1
        }
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hikaye oluşturulurken hata: {str(e)}")

@app.post("/api/stories/generate-image")
async def generate_image(request: GenerateImageRequest):
    try:
        # Generate image prompt from story
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"image_prompt_{request.device_id}_{datetime.utcnow().timestamp()}",
            system_message="Sen hikayelerden görsel tasarım promptları oluşturan bir yapay zekasın. Kısa, açıklayıcı ve görsel olarak zengin promptlar üretiyorsun."
        ).with_model("openai", "gpt-4o-mini")
        
        prompt_message = UserMessage(
            text=f"Bu hikaye için DALL-E'ye vereceğim İNGİLİZCE bir görsel prompt oluştur (max 50 kelime). Hikayenin ana sahnesini ve ruh halini yansıtsın:\n\n{request.story_text[:300]}..."
        )
        
        image_prompt = await chat.send_message(prompt_message)
        
        # Generate image
        image_gen = OpenAIImageGeneration(api_key=EMERGENT_LLM_KEY)
        images = await image_gen.generate_images(
            prompt=image_prompt.strip(),
            model="gpt-image-1",
            number_of_images=1
        )
        
        if images and len(images) > 0:
            image_base64 = base64.b64encode(images[0]).decode('utf-8')
            return {
                "success": True,
                "image_base64": f"data:image/png;base64,{image_base64}",
                "prompt_used": image_prompt.strip()
            }
        else:
            raise HTTPException(status_code=500, detail="Görsel oluşturulamadı")
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Görsel oluşturulurken hata: {str(e)}")

@app.post("/api/stories/save")
async def save_story(request: SaveStoryRequest):
    try:
        story = {
            "device_id": request.device_id,
            "title": request.title,
            "content": request.content,
            "image_base64": request.image_base64,
            "category": request.category,
            "created_at": datetime.utcnow()
        }
        
        result = await stories_collection.insert_one(story)
        
        return {
            "success": True,
            "story_id": str(result.inserted_id),
            "message": "Hikaye kaydedildi!"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hikaye kaydedilirken hata: {str(e)}")

@app.get("/api/stories/list/{device_id}")
async def list_stories(device_id: str):
    try:
        stories = await stories_collection.find(
            {"device_id": device_id}
        ).sort("created_at", -1).to_list(length=100)
        
        story_list = []
        for story in stories:
            story_list.append({
                "id": str(story["_id"]),
                "title": story["title"],
                "content": story["content"],
                "image_base64": story["image_base64"],
                "category": story["category"],
                "created_at": story["created_at"].isoformat()
            })
        
        return {"stories": story_list}
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hikayeler alınırken hata: {str(e)}")

@app.delete("/api/stories/{story_id}")
async def delete_story(story_id: str):
    try:
        result = await stories_collection.delete_one({"_id": ObjectId(story_id)})
        
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Hikaye bulunamadı")
        
        return {"success": True, "message": "Hikaye silindi"}
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hikaye silinirken hata: {str(e)}")

@app.get("/api/user/stats/{device_id}")
async def get_user_stats(device_id: str):
    try:
        user = await users_collection.find_one({"device_id": device_id})
        
        if not user:
            return {
                "daily_count": 0,
                "is_premium": False,
                "remaining_stories": 5
            }
        
        # Reset if needed
        if user.get("last_reset") and datetime.utcnow() - user["last_reset"] > timedelta(days=1):
            await users_collection.update_one(
                {"device_id": device_id},
                {"$set": {"daily_count": 0, "last_reset": datetime.utcnow()}}
            )
            user["daily_count"] = 0
        
        remaining = -1 if user.get("is_premium", False) else 5 - user.get("daily_count", 0)
        
        return {
            "daily_count": user.get("daily_count", 0),
            "is_premium": user.get("is_premium", False),
            "remaining_stories": remaining
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Kullanıcı bilgileri alınırken hata: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)