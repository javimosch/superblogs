# Superblog

A SaaS platform for creating and managing automated blogs. Users can create multiple blogs, configure AI-powered content automation, and publish posts with a modern public-facing blog.

## Features

- **Multi-blog support**: Create and manage multiple blogs per organization
- **AI-powered automation**: Automatically generate blog posts using LLM providers (OpenRouter, Perplexity)
- **Scheduled publishing**: Configure cron schedules for automated post generation
- **Modern dashboard**: Vue 3 CDN-based dashboard with Tailwind CSS + DaisyUI
- **Public blog pages**: SEO-friendly public blog with RSS support
- **Built on saasbackend**: Leverages auth, billing, assets, and admin features

## Tech Stack

- **Backend**: Node.js, Express, MongoDB/Mongoose
- **Frontend**: Vue 3 CDN, Tailwind CSS CDN, DaisyUI CDN
- **Auth/Admin**: saasbackend (JWT auth, admin panel, assets, billing)
- **Templating**: EJS (for public pages)
- **Scheduling**: node-cron

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your settings
```

Required environment variables:
- `MONGODB_URI` - MongoDB connection string
- `JWT_ACCESS_SECRET` - JWT signing secret
- `JWT_REFRESH_SECRET` - JWT refresh token secret
- `ADMIN_USERNAME` / `ADMIN_PASSWORD` - Admin panel credentials

Optional for automation:
- `OPENROUTER_API_KEY` - For AI content generation
- `PERPLEXITY_API_KEY` - For research/citations

### 3. Start MongoDB

```bash
# Using Docker
docker run -d -p 27017:27017 mongo:7

# Or use your existing MongoDB instance
```

### 4. Run the server

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start
```

### 5. Access the app

- **Dashboard**: http://localhost:3000/app
- **Admin Panel**: http://localhost:3000/saas/admin/test
- **Health Check**: http://localhost:3000/health

## Project Structure

```
superblogs/
├── server.js                 # Main entry point
├── src/
│   ├── models/               # Mongoose models
│   │   ├── Blog.js
│   │   ├── BlogPost.js
│   │   ├── AutomationConfig.js
│   │   ├── AutomationRun.js
│   │   └── AutomationLock.js
│   ├── services/             # Business logic
│   │   ├── blogService.js
│   │   ├── automationService.js
│   │   ├── llmService.js
│   │   └── schedulerService.js
│   ├── routes/               # Express routes
│   │   ├── apiBlogRoutes.js
│   │   ├── apiAutomationRoutes.js
│   │   ├── publicBlogRoutes.js
│   │   └── dashboardRoutes.js
│   ├── middleware/           # Express middleware
│   │   └── authMiddleware.js
│   ├── views/                # EJS templates
│   │   ├── dashboard/
│   │   └── public/
│   └── public/               # Static files
├── docs/                     # Documentation
└── ref-saasbackend/          # saasbackend dependency
```

## API Endpoints

### Authentication (via saasbackend)
- `POST /saas/api/auth/register` - Register new user
- `POST /saas/api/auth/login` - Login
- `GET /saas/api/auth/me` - Get current user

### Blogs (JWT required)
- `GET /api/blogs` - List user's blogs
- `POST /api/blogs` - Create blog
- `GET /api/blogs/:blogId` - Get blog
- `PUT /api/blogs/:blogId` - Update blog
- `DELETE /api/blogs/:blogId` - Delete blog

### Posts (JWT required)
- `GET /api/blogs/:blogId/posts` - List posts
- `POST /api/blogs/:blogId/posts` - Create post
- `GET /api/blogs/:blogId/posts/:postId` - Get post
- `PUT /api/blogs/:blogId/posts/:postId` - Update post
- `PUT /api/blogs/:blogId/posts/:postId/publish` - Publish post
- `PUT /api/blogs/:blogId/posts/:postId/unpublish` - Unpublish post
- `DELETE /api/blogs/:blogId/posts/:postId` - Delete post

### Automation (JWT required)
- `GET /api/automation/:blogId/config` - Get automation config
- `PUT /api/automation/:blogId/config` - Update automation config
- `GET /api/automation/:blogId/runs` - List automation runs
- `POST /api/automation/:blogId/run-now` - Trigger manual run

### Public Blog (no auth)
- `GET /b/:blogSlug` - Blog home page
- `GET /b/:blogSlug/:postSlug` - Post page
- `GET /b/:blogSlug/rss.xml` - RSS feed

## Automation Configuration

Example automation config:

```json
{
  "enabled": true,
  "scheduleEnabled": true,
  "cron": "0 9 * * 1,3,5",
  "timezone": "UTC",
  "runsPerDayLimit": 1,
  "topics": [
    { "key": "tech", "label": "Technology", "weight": 3 },
    { "key": "business", "label": "Business", "weight": 2 }
  ],
  "research": {
    "providerKey": "Perplexity",
    "model": "sonar"
  },
  "generation": {
    "providerKey": "OpenRouter",
    "model": "google/gemini-2.5-flash-lite"
  },
  "dryRun": false
}
```

## License

ISC
