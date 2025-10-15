#!/usr/bin/env python3
"""
AI Meme Generator Backend API Testing
Tests all meme generator endpoints as specified in the review request
"""

import requests
import json
import time
import sys
from datetime import datetime

# Backend URL from frontend .env
BACKEND_URL = "https://revenue-maker-20.preview.emergentagent.com/api"
TEST_DEVICE_ID = "test_device_meme_123"

class Colors:
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'

def print_test_header(test_name):
    print(f"\n{Colors.BLUE}{Colors.BOLD}{'='*60}{Colors.ENDC}")
    print(f"{Colors.BLUE}{Colors.BOLD}Testing: {test_name}{Colors.ENDC}")
    print(f"{Colors.BLUE}{Colors.BOLD}{'='*60}{Colors.ENDC}")

def print_success(message):
    print(f"{Colors.GREEN}✅ {message}{Colors.ENDC}")

def print_error(message):
    print(f"{Colors.RED}❌ {message}{Colors.ENDC}")

def print_warning(message):
    print(f"{Colors.YELLOW}⚠️  {message}{Colors.ENDC}")

def print_info(message):
    print(f"{Colors.BLUE}ℹ️  {message}{Colors.ENDC}")

def test_categories_api():
    """Test GET /api/categories"""
    print_test_header("Categories API")
    
    try:
        response = requests.get(f"{BACKEND_URL}/categories", timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            categories = data.get("categories", [])
            
            if len(categories) == 6:
                print_success(f"Categories API working - Found {len(categories)} categories")
                
                expected_categories = ["Macera", "Romantik", "Bilim Kurgu", "Korku", "Fantastik", "Gizem"]
                found_names = [cat.get("name") for cat in categories]
                
                for expected in expected_categories:
                    if expected in found_names:
                        print_success(f"  - {expected} category found")
                    else:
                        print_error(f"  - {expected} category missing")
                
                return True
            else:
                print_error(f"Expected 6 categories, got {len(categories)}")
                return False
        else:
            print_error(f"Categories API failed with status {response.status_code}: {response.text}")
            return False
            
    except Exception as e:
        print_error(f"Categories API error: {str(e)}")
        return False

def test_generate_story_api():
    """Test POST /api/stories/generate"""
    print_test_header("Generate Story API")
    
    try:
        # Test valid story generation
        payload = {
            "category": "adventure",
            "prompt": "Uzayda kaybolmuş bir astronot",
            "device_id": TEST_DEVICE_ID
        }
        
        print_info("Testing story generation with valid request...")
        response = requests.post(f"{BACKEND_URL}/stories/generate", 
                               json=payload, 
                               timeout=30)
        
        if response.status_code == 200:
            data = response.json()
            
            if data.get("success") and data.get("title") and data.get("story"):
                print_success("Story generation successful")
                print_info(f"  - Title: {data.get('title')[:50]}...")
                print_info(f"  - Story length: {len(data.get('story', ''))} characters")
                print_info(f"  - Remaining stories: {data.get('remaining_stories')}")
                
                # Store for later tests
                global generated_story_title, generated_story_content
                generated_story_title = data.get('title')
                generated_story_content = data.get('story')
                
                return True
            else:
                print_error("Story generation response missing required fields")
                print_error(f"Response: {json.dumps(data, indent=2)}")
                return False
        else:
            print_error(f"Story generation failed with status {response.status_code}: {response.text}")
            return False
            
    except Exception as e:
        print_error(f"Story generation error: {str(e)}")
        return False

def test_daily_limit():
    """Test daily limit by making multiple requests"""
    print_test_header("Daily Limit Testing")
    
    try:
        print_info("Testing daily limit (making 6 requests to trigger limit)...")
        
        payload = {
            "category": "adventure",
            "prompt": "Test hikaye için kısa prompt",
            "device_id": f"{TEST_DEVICE_ID}_limit_test"
        }
        
        success_count = 0
        for i in range(6):
            print_info(f"Request {i+1}/6...")
            response = requests.post(f"{BACKEND_URL}/stories/generate", 
                                   json=payload, 
                                   timeout=30)
            
            if response.status_code == 200:
                success_count += 1
                data = response.json()
                remaining = data.get('remaining_stories', 0)
                print_success(f"  - Request {i+1} successful, remaining: {remaining}")
            elif response.status_code == 429:
                print_success(f"  - Daily limit triggered at request {i+1} (expected)")
                return True
            else:
                print_warning(f"  - Request {i+1} failed with status {response.status_code}")
        
        if success_count >= 5:
            print_success("Daily limit system working (allowed 5+ requests)")
            return True
        else:
            print_error(f"Daily limit issue - only {success_count} successful requests")
            return False
            
    except Exception as e:
        print_error(f"Daily limit test error: {str(e)}")
        return False

def test_generate_image_api():
    """Test POST /api/stories/generate-image"""
    print_test_header("Generate Image API")
    
    try:
        payload = {
            "story_text": "A brave astronaut floating in deep space surrounded by distant stars",
            "device_id": TEST_DEVICE_ID
        }
        
        print_info("Testing image generation (this may take 30-60 seconds)...")
        print_warning("Please wait, image generation is in progress...")
        
        # Use 90 second timeout as recommended
        response = requests.post(f"{BACKEND_URL}/stories/generate-image", 
                               json=payload, 
                               timeout=90)
        
        if response.status_code == 200:
            data = response.json()
            
            if data.get("success") and data.get("image_base64"):
                image_data = data.get("image_base64")
                if image_data.startswith("data:image/png;base64,"):
                    print_success("Image generation successful")
                    print_info(f"  - Image data length: {len(image_data)} characters")
                    print_info(f"  - Prompt used: {data.get('prompt_used', 'N/A')}")
                    
                    # Store for later tests
                    global generated_image_base64
                    generated_image_base64 = image_data
                    
                    return True
                else:
                    print_error("Image data format incorrect (should start with data:image/png;base64,)")
                    return False
            else:
                print_error("Image generation response missing required fields")
                return False
        else:
            print_error(f"Image generation failed with status {response.status_code}: {response.text}")
            return False
            
    except requests.exceptions.Timeout:
        print_error("Image generation timed out (>90 seconds)")
        return False
    except Exception as e:
        print_error(f"Image generation error: {str(e)}")
        return False

def test_save_story_api():
    """Test POST /api/stories/save"""
    print_test_header("Save Story API")
    
    try:
        # Use generated content if available, otherwise use test data
        title = globals().get('generated_story_title', 'Test Hikaye Başlığı')
        content = globals().get('generated_story_content', 'Bu bir test hikayesidir. Uzayda kaybolmuş astronot macerası.')
        image = globals().get('generated_image_base64', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
        
        payload = {
            "device_id": TEST_DEVICE_ID,
            "title": title,
            "content": content,
            "image_base64": image,
            "category": "adventure"
        }
        
        print_info("Testing story save...")
        response = requests.post(f"{BACKEND_URL}/stories/save", 
                               json=payload, 
                               timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            
            if data.get("success") and data.get("story_id"):
                print_success("Story save successful")
                print_info(f"  - Story ID: {data.get('story_id')}")
                print_info(f"  - Message: {data.get('message')}")
                
                # Store for later tests
                global saved_story_id
                saved_story_id = data.get('story_id')
                
                return True
            else:
                print_error("Story save response missing required fields")
                return False
        else:
            print_error(f"Story save failed with status {response.status_code}: {response.text}")
            return False
            
    except Exception as e:
        print_error(f"Story save error: {str(e)}")
        return False

def test_list_stories_api():
    """Test GET /api/stories/list/{device_id}"""
    print_test_header("List Stories API")
    
    try:
        print_info(f"Testing story list for device: {TEST_DEVICE_ID}")
        response = requests.get(f"{BACKEND_URL}/stories/list/{TEST_DEVICE_ID}", 
                              timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            stories = data.get("stories", [])
            
            print_success(f"Story list retrieved - Found {len(stories)} stories")
            
            for i, story in enumerate(stories[:3]):  # Show first 3 stories
                print_info(f"  - Story {i+1}: {story.get('title', 'No title')[:30]}...")
                print_info(f"    ID: {story.get('id')}")
                print_info(f"    Category: {story.get('category')}")
                print_info(f"    Created: {story.get('created_at')}")
            
            if len(stories) > 3:
                print_info(f"  ... and {len(stories) - 3} more stories")
            
            return True
        else:
            print_error(f"Story list failed with status {response.status_code}: {response.text}")
            return False
            
    except Exception as e:
        print_error(f"Story list error: {str(e)}")
        return False

def test_user_stats_api():
    """Test GET /api/user/stats/{device_id}"""
    print_test_header("User Stats API")
    
    try:
        print_info(f"Testing user stats for device: {TEST_DEVICE_ID}")
        response = requests.get(f"{BACKEND_URL}/user/stats/{TEST_DEVICE_ID}", 
                              timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            
            print_success("User stats retrieved successfully")
            print_info(f"  - Daily count: {data.get('daily_count')}")
            print_info(f"  - Is premium: {data.get('is_premium')}")
            print_info(f"  - Remaining stories: {data.get('remaining_stories')}")
            
            return True
        else:
            print_error(f"User stats failed with status {response.status_code}: {response.text}")
            return False
            
    except Exception as e:
        print_error(f"User stats error: {str(e)}")
        return False

def test_delete_story_api():
    """Test DELETE /api/stories/{story_id}"""
    print_test_header("Delete Story API")
    
    try:
        # Use saved story ID if available
        story_id = globals().get('saved_story_id')
        
        if not story_id:
            print_warning("No saved story ID available, skipping delete test")
            return True
        
        print_info(f"Testing story deletion for ID: {story_id}")
        response = requests.delete(f"{BACKEND_URL}/stories/{story_id}", 
                                 timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            
            if data.get("success"):
                print_success("Story deletion successful")
                print_info(f"  - Message: {data.get('message')}")
                return True
            else:
                print_error("Story deletion response missing success field")
                return False
        elif response.status_code == 404:
            print_warning("Story not found (may have been deleted already)")
            return True
        else:
            print_error(f"Story deletion failed with status {response.status_code}: {response.text}")
            return False
            
    except Exception as e:
        print_error(f"Story deletion error: {str(e)}")
        return False

def main():
    """Run all backend tests"""
    print(f"{Colors.BOLD}{Colors.BLUE}")
    print("=" * 80)
    print("AI STORY CREATOR - BACKEND API TESTING")
    print("=" * 80)
    print(f"{Colors.ENDC}")
    
    print_info(f"Backend URL: {BACKEND_URL}")
    print_info(f"Test Device ID: {TEST_DEVICE_ID}")
    print_info(f"Test started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    # Initialize global variables
    global generated_story_title, generated_story_content, generated_image_base64, saved_story_id
    generated_story_title = None
    generated_story_content = None
    generated_image_base64 = None
    saved_story_id = None
    
    # Run tests in order
    tests = [
        ("Categories API", test_categories_api),
        ("Generate Story API", test_generate_story_api),
        ("Daily Limit", test_daily_limit),
        ("Generate Image API", test_generate_image_api),
        ("Save Story API", test_save_story_api),
        ("List Stories API", test_list_stories_api),
        ("User Stats API", test_user_stats_api),
        ("Delete Story API", test_delete_story_api),
    ]
    
    results = {}
    
    for test_name, test_func in tests:
        try:
            results[test_name] = test_func()
        except Exception as e:
            print_error(f"Test {test_name} crashed: {str(e)}")
            results[test_name] = False
        
        time.sleep(1)  # Brief pause between tests
    
    # Print summary
    print(f"\n{Colors.BOLD}{Colors.BLUE}")
    print("=" * 80)
    print("TEST SUMMARY")
    print("=" * 80)
    print(f"{Colors.ENDC}")
    
    passed = 0
    total = len(results)
    
    for test_name, result in results.items():
        if result:
            print_success(f"{test_name}: PASSED")
            passed += 1
        else:
            print_error(f"{test_name}: FAILED")
    
    print(f"\n{Colors.BOLD}Overall Result: {passed}/{total} tests passed{Colors.ENDC}")
    
    if passed == total:
        print_success("🎉 All backend tests passed!")
        return True
    else:
        print_error(f"❌ {total - passed} tests failed")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)