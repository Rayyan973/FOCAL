# FOCAL - The Clarity Guardian

**Payment Confusion Detector** - A computer vision system that monitors eye movements during checkout to detect user confusion and provide real-time contextual help.

## 🎯 Project Overview

FOCAL (Focused Ocular Confusion Analysis & Learning) is an innovative eye-tracking solution for fintech checkout optimization. It detects when users are confused by analyzing gaze patterns (fixations, saccades, regressions) and responds with adaptive UI interventions to reduce cart abandonment and improve user understanding.

## ✨ Key Features

- **Real-time Eye Tracking**: Uses WebGazeJS to track gaze coordinates via webcam
- **Confusion Detection**: Advanced algorithm detects confusion based on:
  - Dwell time on specific areas
  - Repeated visits to the same text block
  - Rapid eye jumps between distant elements
  - Oscillation patterns
- **Adaptive UI Responses**:
  - **Mild Confusion**: Subtle visual highlights and tooltips
  - **Moderate Confusion**: Auto-expand sections, inline clarifications
  - **Sustained Confusion**: Offer human support via chatbot
- **Privacy-First**: All processing happens locally in the browser, no data sent to servers
- **Analytics Dashboard**: Real-time heatmaps, metrics, and session analytics

## 🚀 Quick Start

### Prerequisites

1. **Node.js** (v14 or higher) - For running the local server
   ```bash
   node --version  # Check if installed
   ```

2. **Modern Web Browser** with:
   - Webcam access capability
   - JavaScript enabled
   - HTTPS or localhost (required for webcam access)

3. **WebGazeJS Library** - Automatically loaded via CDN (no installation needed)

4. **Chart.js** - Automatically loaded via CDN for analytics visualization

### Installation & Running

1. **Clone or navigate to the project directory:**
   ```bash
   cd /home/rayyan/projects/FOCAL
   ```

2. **Install HTTP server (if not already installed):**
   ```bash
   npm install -g http-server
   # OR use npx (no installation needed)
   ```

3. **Start the local server:**
   ```bash
   npm start
   # OR
   npx http-server . -p 8080 -c-1
   ```

4. **Open in browser:**
   - Navigate to `http://localhost:8080`
   - **Important**: Use `localhost` or `127.0.0.1` (HTTPS required for webcam in production)

5. **Grant webcam permissions** when prompted by your browser

## 📋 Usage Guide

### First Time Setup

1. **Consent Modal**: When you first load the page, you'll see a privacy consent modal
   - Click "Enable Eye Tracking" to proceed with FOCAL
   - Click "Continue Without Tracking" to use checkout without eye tracking

2. **Calibration**: If you enable tracking:
   - You'll be prompted to calibrate by looking at 9 dots on screen
   - Follow the on-screen instructions
   - This takes ~30 seconds and improves accuracy

3. **Tracking Indicator**: 
   - Green indicator (top-right) = Tracking active
   - Red indicator = Tracking inactive
   - Click to pause/resume tracking anytime

### Using the Checkout

1. **Normal Flow**: Simply review items and complete payment as usual
2. **Confusion Detection**: If you hesitate or re-read sections:
   - Tooltips appear with helpful explanations
   - Sections auto-expand with details
   - After sustained confusion, a help chatbot appears

3. **Analytics Dashboard**: Click "📊 View Analytics" (bottom-left) to see:
   - Gaze heatmap visualization
   - Confusion events timeline
   - Intervention metrics
   - Completion statistics

## 🏗️ Architecture

### Phase Implementation

- **Phase 0**: Scope lock & project structure ✅
- **Phase 1**: Checkout UI foundation with semantic zones ✅
- **Phase 2**: Privacy & consent layer ✅
- **Phase 3**: WebGazeJS eye tracking integration ✅
- **Phase 4**: Gaze-to-zone mapping ✅
- **Phase 5**: Confusion metrics engine ✅
- **Phase 6**: Confusion detection logic ✅
- **Phase 7**: Adaptive UI response layer ✅
- **Phase 8**: Feedback loop & resolution detection ✅
- **Phase 9**: Validation dashboard with heatmaps ✅
- **Phase 10**: Error handling & polish ✅

### File Structure

```
FOCAL/
├── index.html              # Main HTML structure
├── styles/
│   └── main.css           # All styling
├── js/
│   ├── config.js          # Configuration & thresholds
│   ├── zones.js           # Zone mapping system
│   ├── gaze-tracker.js    # WebGazeJS integration
│   ├── confusion-detector.js  # Confusion detection algorithm
│   ├── adaptive-ui.js     # UI response layer
│   ├── analytics.js       # Analytics & dashboard
│   └── main.js            # Main app controller
├── package.json           # Project metadata
└── README.md             # This file
```

### Key Components

1. **ZoneManager** (`zones.js`): Maps UI elements to semantic zones
2. **GazeTracker** (`gaze-tracker.js`): Handles WebGazeJS, calibration, gaze streaming
3. **ConfusionDetector** (`confusion-detector.js`): Analyzes gaze patterns, detects confusion
4. **AdaptiveUI** (`adaptive-ui.js`): Responds to confusion with contextual help
5. **Analytics** (`analytics.js`): Tracks metrics, generates heatmaps, visualizations

## 🔧 Configuration

Edit `js/config.js` to customize:

- **Confusion Thresholds**: Dwell time, revisit count, saccade distance
- **UI Response Delays**: Tooltip delay, animation duration
- **Privacy Settings**: Local-only processing, data persistence

```javascript
thresholds: {
    dwellTime: 5000,        // 5 seconds
    revisitCount: 3,
    saccadeDistance: 300,   // pixels
    sustainedConfusionDuration: 15000  // 15 seconds
}
```

## 🔒 Privacy & Ethics

- ✅ **Local Processing**: All gaze data processed in browser, never sent to server
- ✅ **No Storage**: No images, videos, or personal data stored
- ✅ **User Control**: One-click disable, clear consent flow
- ✅ **Transparency**: Visual indicator shows when tracking is active
- ✅ **Opt-out**: Users can continue checkout without tracking

## 🧪 Testing & Demo

### Demo Scenarios

1. **Normal User Flow**:
   - Accept consent → Calibrate → Complete checkout normally
   - Observe minimal interventions

2. **Confused User Flow**:
   - Accept consent → Calibrate
   - Deliberately hesitate on "Total Summary" or "Terms"
   - Watch tooltips appear, sections expand
   - After 15 seconds, chatbot appears

3. **Privacy Opt-out**:
   - Decline consent → Continue without tracking
   - Checkout works normally, no eye tracking

### Validation

- Check analytics dashboard for:
  - Gaze heatmap accuracy
  - Confusion event detection
  - Intervention effectiveness
  - Completion metrics

## 🐛 Troubleshooting

### Webcam Not Working
- Ensure browser has camera permissions
- Check if another app is using the webcam
- Try refreshing the page
- Use HTTPS or localhost (required for webcam)

### Calibration Fails
- Ensure good lighting
- Sit at comfortable distance from screen
- Try recalibrating
- Continue without tracking if needed

### Tracking Inaccurate
- Recalibrate (click tracking indicator)
- Adjust lighting conditions
- Ensure stable head position
- Check webcam quality

## 📊 Metrics Tracked

- **Time to Completion**: Total checkout time
- **Confusion Events**: Number of confusion detections
- **Interventions Shown**: Tooltips, expansions, chatbot offers
- **Gaze Heatmap**: Visual representation of where users looked
- **Zone Metrics**: Per-zone dwell time, revisits, saccades

## 🎯 Success Criteria

✅ Confusion detected before abandonment  
✅ UI responds contextually to confusion  
✅ User proceeds without manual help  
✅ Privacy controls visible and respected  
✅ All processing happens locally  
✅ Graceful degradation when tracking unavailable  

## 🚧 Future Enhancements

- Machine learning model for improved confusion detection
- A/B testing framework for intervention effectiveness
- Multi-language support
- Mobile device compatibility
- Integration with real payment processors
- Advanced heatmap analytics

## 📝 License

MIT License - Feel free to use for hackathon or learning purposes

## 👥 Credits

Built for Fintech Hackathon - "The Clarity Guardian" project

---

**Note**: This is a demonstration/prototype system. For production use, additional security, privacy, and performance optimizations would be required.
