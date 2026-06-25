
# Tale Toons Website

A full-stack web application for creating personalized animated stories for children with AI-powered story and scene generation.

## Project Overview

Tale Toons is a comprehensive platform that combines:
- **Frontend**: Interactive React-based web interface with TypeScript
- **Backend**: Node.js/Express server with database management
- **AI Service**: Python-based service for story and image generation using Flux and LTX models
- **Authentication**: Secure parent and child account management with PIN protection
- **Content Generation**: AI-powered story generation and video scene creation

## Tech Stack

### Frontend
- React 18 with TypeScript
- Vite (build tool)
- Component-based architecture
- Responsive UI with custom styling
- Context API for state management

### Backend
- Node.js with Express.js
- Database integration (JavaScript/Node.js)
- RESTful API

### AI Service
- Python Flask
- Flux image generation model
- LTX video generation model
- Story generation pipeline

## Project Structure

```
├── src/                          # Frontend source code
│   ├── components/               # React components
│   ├── contexts/                 # React Context for state management
│   ├── utils/                    # Utility functions (database, OTP service)
│   ├── styles/                   # Global styles
│   └── App.tsx                   # Main application component
├── backend/                      # Node.js backend server
│   ├── server.js                 # Express server setup
│   └── database.js               # Database operations
├── ai_service/                   # Python AI service
│   ├── app.py                    # Flask application
│   ├── generate.py               # Story generation logic
│   ├── flux_modal.py             # Flux image generation
│   ├── ltx_modal.py              # LTX video generation
│   └── requirements.txt          # Python dependencies
├── deploy/                       # Deployment configuration
│   ├── nginx.conf                # Nginx configuration
│   ├── ecosystem.config.js       # PM2 ecosystem configuration
│   └── setup.sh                  # Deployment setup script
├── public/                       # Static public assets
├── assets/                       # Generated content storage
│   ├── characters/               # Character images
│   ├── scenes/                   # Scene images
│   └── videos/                   # Generated videos
└── build/                        # Production build output
```

## Key Features

- **User Accounts**: Parent and child account management
- **Child Profiles**: Create and manage multiple child profiles
- **Parental Controls**: PIN-protected parental dashboard with content filtering
- **Story Generation**: AI-powered story creation based on user preferences
- **Scene Visualization**: Generated images for story scenes
- **Video Generation**: Create animated story videos
- **Story History**: Track and replay previously generated stories
- **Video Preview**: Preview generated content before playback

## Getting Started

### Prerequisites
- Node.js (v14+)
- npm or yarn
- Python 3.8+
- Git

### Frontend Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```

3. Build for production:
   ```bash
   npm run build
   ```

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install Node.js dependencies:
   ```bash
   npm install
   ```

3. Start the server:
   ```bash
   node server.js
   ```

### AI Service Setup

1. Navigate to the AI service directory:
   ```bash
   cd ai_service
   ```

2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```

3. Start the service:
   ```bash
   python app.py
   ```

## Development

### Running the Full Application

1. Start the AI service (Python):
   ```bash
   cd ai_service && python app.py
   ```

2. Start the backend (Node.js):
   ```bash
   cd backend && node server.js
   ```

3. Start the frontend (React):
   ```bash
   npm run dev
   ```

### Building for Production

1. Build the frontend:
   ```bash
   npm run build
   ```

2. Deploy the build output and backend to your server

See [deploy/DEPLOY_GUIDE.md](deploy/DEPLOY_GUIDE.md) for detailed deployment instructions.

## Deployment

The project includes deployment configuration using:
- **PM2** for process management
- **Nginx** as reverse proxy
- **Docker** support (configuration available)

See [deploy/DEPLOY_GUIDE.md](deploy/DEPLOY_GUIDE.md) for detailed deployment steps.

## Environment Configuration

Create a `.env` file in the root directory with necessary environment variables:
```
REACT_APP_API_URL=http://localhost:3000
PYTHON_SERVICE_URL=http://localhost:5000
DATABASE_URL=your_database_connection_string
```

## Contributing

Contributions are welcome! Please follow the existing code structure and conventions.

## License

This project is proprietary and confidential.

## Support

For issues and support, please refer to the project documentation or contact the development team.
  