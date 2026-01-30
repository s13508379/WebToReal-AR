# 3D PNG Layer Animator

A powerful web-based tool for creating AR (Augmented Reality) experiences with 3D models, images, and audio timeline animations. This application allows you to compose layered 3D scenes with custom animations and export them as AR.js compatible web experiences.

## 🌟 Features

### Core Functionality
- **3D Scene Composition**: Add and arrange PNG images and 3D models (GLTF/GLB) in 3D space
- **Timeline Animation System**: Adobe After Effects-style timeline editor for creating complex animations
- **Audio Integration**: Add audio tracks with timeline synchronization and segment-based playback
- **AR Export**: Generate AR.js compatible HTML files for web-based augmented reality
- **Project Management**: Save and load complete projects with all assets and timeline data

### Animation System
- **Timeline Editor**: Professional timeline interface with multiple tracks and segments
- **Custom Effects**: Built-in animation effects including:
  - Swing to Target
  - Zigzag Movement
  - Pendulum Motion
  - Wave Animation
  - Bounce Effects
  - Spiral Movement
  - Elastic Motion
  - Shake Effects
  - Stop/Freeze Effects
- **GLTF Animation Control**: Play, pause, and control built-in 3D model animations
- **Audio Timeline**: Synchronize audio with visual animations using segments

### Advanced Features
- **Transform Gizmos**: Interactive 3D manipulation tools (translate, rotate, scale)
- **Layer Management**: Hierarchical layer system with visibility controls
- **Real-time Preview**: Live preview of animations and effects
- **QR Code Generation**: Automatic QR code creation for AR marker patterns
- **Export Options**: Multiple export formats (JSON, AR.js HTML)

## 🚀 Getting Started

### Prerequisites
- Modern web browser with WebGL support
- Local web server (for file operations and AR testing)

### Installation
1. Clone or download the project files
2. Ensure all files are in the correct directory structure:
```
AR_POSTER/
├── index.html
├── config.js
├── test_model.json
├── css/
│   └── styles.css
└── js/
    ├── animationControls.js
    ├── animationTimelineEditor.js
    ├── audioControls.js
    ├── buttonControls.js
    ├── dynamicLayoutControls.js
    ├── generateHtmlControls.js
    ├── gizmoControls.js
    ├── gltfControls.js
    ├── layerControls.js
    ├── scriptControls.js
    └── threeControls.js
```

### Running the Application
1. Start a local web server in the project directory
2. Open `index.html` in your web browser
3. Begin creating your 3D AR experience

## 📖 User Guide

### Basic Workflow

#### 1. Project Setup
- Enter a project name in the "Project Name" field
- Set the website URL for QR code generation
- Choose a background color for your scene

#### 2. Adding Assets
- **Images**: Click "Add Layer" and select PNG/JPG files
- **3D Models**: Click "Add 3D Model" and select GLTF/GLB files
- **Audio**: Use the timeline "Add Audio Track" button

#### 3. Layer Management
- Select layers from the layers list
- Use transform gizmos to position, rotate, and scale objects
- Adjust properties in the control panel:
  - Position (X, Y, Z coordinates)
  - Rotation (X, Y, Z angles)
  - Scale (uniform scaling)
  - Transparency (0-1 alpha value)

#### 4. Timeline Animation
- Open the timeline panel at the bottom
- Add animation segments by right-clicking on layer tracks
- Configure animation effects and parameters
- Set animation duration and easing functions
- Use playback controls to preview animations

#### 5. Audio Integration
- Add audio files to the timeline
- Create audio segments with start/end positions
- Configure audio effects (fade in/out, volume changes, speed adjustments)
- Synchronize audio with visual animations

#### 6. Export
- **Model Export**: Save project as JSON for later editing
- **AR Export**: Generate AR.js HTML file for web deployment

### Timeline Editor Controls

#### Playback Controls
- **Play/Pause** (▶/⏸): Start or pause timeline playback
- **Stop** (⏹): Stop playback and reset to beginning
- **Previous/Next Frame** (⏮/⏭): Navigate frame by frame
- **Loop** (🔁): Toggle timeline looping

#### Animation Segments
- **Right-click** on layer tracks to add animation segments
- **Drag** segment edges to adjust timing
- **Double-click** segments to edit parameters
- **Delete** key to remove selected segments

#### Audio Timeline
- **Audio Segments**: Define when audio plays during timeline
- **Audio Start/End Position**: Set which part of audio file to play
- **Volume Controls**: Adjust audio volume (read-only display)
- **Audio Effects**: Apply timeline-based audio effects

### Animation Effects Reference

#### Transform Effects
- **Swing to Target**: Pendulum-like motion toward a target position
- **Zigzag to Target**: Zigzag path movement to destination
- **Pendulum Move**: Continuous pendulum rotation
- **Wave to Target**: Sine wave motion with forward movement
- **Bounce**: Bouncing motion (horizontal or vertical)
- **Spiral**: Spiral movement with configurable radius and rotations
- **Elastic Move**: Elastic stretching effect during movement
- **Shake**: Rapid shaking motion with intensity control

#### Special Effects
- **Stop**: Freeze all animations at current frame
- **Custom Position/Rotation/Scale**: Direct keyframe animation
- **Opacity Changes**: Fade in/out effects

#### Audio Effects
- **Fade In/Out**: Gradual volume changes
- **Speed Up/Slow Down**: Playback rate modifications
- **Volume Pulse**: Rhythmic volume oscillation

## 🔧 Technical Details

### Architecture
The application is built using:
- **Three.js**: 3D rendering and scene management
- **Web Audio API**: Audio processing and playback
- **Canvas API**: Timeline rendering and UI elements
- **File API**: Asset loading and project management

### Key Components

#### Core Systems
- `threeControls.js`: 3D scene management and rendering
- `layerControls.js`: Layer hierarchy and selection
- `gizmoControls.js`: Interactive 3D transformation tools

#### Animation System
- `animationTimelineEditor.js`: Timeline interface and segment management
- `animationControls.js`: Animation playback and effects processing

#### Audio System
- `audioControls.js`: Audio track management and playback
- Timeline-based audio synchronization with segment positioning

#### Export System
- `generateHtmlControls.js`: AR.js HTML generation
- Project serialization and asset management

### File Formats

#### Supported Asset Formats
- **Images**: PNG, JPG, JPEG
- **3D Models**: GLTF, GLB
- **Audio**: MP3, WAV, OGG

#### Export Formats
- **Project Files**: JSON with complete scene and timeline data
- **AR Experiences**: HTML files with embedded A-Frame/AR.js

### Audio System Technical Details

#### Volume Control
- HTML audio elements support volume range 0.0-1.0
- Volume controls are read-only to prevent invalid values
- Visual feedback shows current volume levels

#### Timeline Synchronization
- Audio segments define playback regions within audio files
- Start/End positions allow playing specific portions of audio
- Automatic looping within defined segments
- Resynchronization prevents audio drift during playback

#### Segment-Based Playback
- Audio only plays when timeline segments are active
- No background audio playback outside of segments
- Smooth transitions between segments
- Support for multiple overlapping audio tracks

## 🎯 Use Cases

### Educational Content
- Interactive 3D learning materials
- Historical reconstructions
- Scientific visualizations
- Art and design presentations

### Marketing and Advertising
- Product demonstrations
- Interactive brand experiences
- Event presentations
- Promotional materials

### Entertainment
- Interactive storytelling
- Game prototypes
- Art installations
- Music visualizations

### Training and Simulation
- Equipment operation guides
- Safety training materials
- Process demonstrations
- Virtual tours

## 🔍 Troubleshooting

### Common Issues

#### Models Not Loading
- Ensure GLTF/GLB files are properly formatted
- Check file size limitations
- Verify texture paths in GLTF files

#### Audio Not Playing
- Confirm audio file formats are supported
- Check browser audio permissions
- Verify timeline segments are properly configured
- Ensure audio start/end positions are valid

#### Animation Issues
- Verify timeline duration is sufficient for animations
- Check easing function settings
- Confirm layer visibility settings
- Review animation segment timing

#### Export Problems
- Ensure project name is set
- Check that all referenced assets exist
- Verify timeline data integrity

### Browser Compatibility
- Chrome/Chromium: Full support
- Firefox: Full support
- Safari: Partial support (some audio features may be limited)
- Edge: Full support

### Performance Optimization
- Optimize 3D model polygon counts
- Compress texture images
- Limit simultaneous audio tracks
- Use appropriate timeline durations

## 🤝 Contributing

### Development Setup
1. Clone the repository
2. Set up a local development server
3. Make changes to the appropriate module files
4. Test thoroughly across different browsers

### Code Structure
- Each major feature is contained in its own JavaScript module
- CSS styling is centralized in `styles.css`
- Configuration is managed through `config.js`

### Adding New Features
- Follow the existing modular architecture
- Add new animation effects in `animationControls.js`
- Extend timeline functionality in `animationTimelineEditor.js`
- Update export systems in `generateHtmlControls.js`
