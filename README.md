# 🌾 FarmMind – AI Farm Memory System

An AI-powered farming assistant that uses weather forecasts to generate intelligent farming recommendations and stores every recommendation as long-term farm memory.

---

## 🚀 Quick Start

### 1. Add Your API Keys

Copy `.env.example` to `.env` and fill in your keys:

```bash
cp .env.example .env
```

Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
OPENWEATHER_API_KEY=your_actual_openweathermap_api_key
```

**Get API Keys:**
- 🤖 **Gemini AI:** [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
- 🌤️ **OpenWeatherMap:** [https://openweathermap.org/api](https://openweathermap.org/api) (Free tier)

### 2. Install Dependencies

```bash
pip install -r requirements.txt
```

### 3. Run the Application

```bash
cd backend
python app.py
```

Open your browser at: **http://localhost:8000**

---

## 📁 Project Structure

```
farmmind/
├── backend/
│   ├── app.py          # FastAPI application entry point
│   ├── database.py     # SQLite setup & connection
│   ├── models.py       # Pydantic request/response schemas
│   ├── routes.py       # All API endpoints
│   ├── weather.py      # OpenWeatherMap integration
│   ├── gemini.py       # Google Gemini AI integration
│   └── startup.py      # Env loader helper
├── frontend/
│   ├── index.html      # Login/Register page
│   ├── dashboard.html  # Main dashboard
│   ├── style.css       # Premium dark-mode stylesheet
│   └── script.js       # All dashboard JavaScript
├── database/
│   └── farmmind.db     # Auto-created SQLite database
├── .env.example        # API key template
├── .env                # Your keys (create this)
└── requirements.txt    # Python dependencies
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new farmer |
| POST | `/api/auth/login` | Login |
| GET | `/api/farms` | Get all user farms |
| POST | `/api/farms` | Create new farm |
| DELETE | `/api/farms/{id}` | Delete farm |
| GET | `/api/weather/{farm_id}` | Get weather for farm |
| POST | `/api/recommend/{farm_id}` | Generate AI recommendation |
| GET | `/api/memory/{farm_id}` | Get memory timeline |
| PATCH | `/api/memory/{id}` | Update farmer notes |
| GET | `/api/memory/{farm_id}/stats` | Memory statistics |

Interactive API docs: **http://localhost:8000/api/docs**

---

## 🗄️ Database Schema

```sql
users          (id, name, email, password, created_at)
farms          (id, user_id, farm_name, location, crop, created_at)
weather_history(id, farm_id, date, temperature, humidity, rainfall, ...)
farm_memory    (id, farm_id, date, weather_summary, crop, ai_recommendation, ...)
```

---

## ✨ Features

- 🔐 **Auth** – Register & login system
- 🌾 **Farm Management** – Add/delete multiple farms with location & crop
- 🌤️ **Live Weather** – Current conditions + 5-day forecast
- 🤖 **Gemini AI** – Irrigation, fertilizer, crop care, and alerts
- 📚 **Farm Memory** – Every recommendation stored and searchable
- 🔁 **Similar Memory Detection** – Finds past advice for similar weather
- 📝 **Farmer Notes** – Log what you did and the outcome
- 📊 **Memory Stats** – Aggregated farm intelligence over time

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JS, Bootstrap 5 |
| Backend | Python FastAPI |
| Database | SQLite |
| AI | Google Gemini 1.5 Flash |
| Weather | OpenWeatherMap API |
