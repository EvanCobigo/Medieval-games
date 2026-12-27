# Game Brief: Island Circuit

## In your words

make me a plane simulator. high quality, make no mistakes.
Do something with this:
Graphics & Rendering

* Anisotropic Filtering (AF)
* Ray Tracing
* Path Tracing
* Physically Based Rendering (PBR)
* Global Illumination (Lumen, SVOGI, VXGI, RTGI)
* Anti-Aliasing (TAA, MSAA, SMAA, DLAA)
* Temporal & AI Upscaling (DLSS, FSR, XeSS)
* Ambient Occlusion (SSAO, HBAO+, GTAO, RTAO)
* High-Resolution & 4K Textures
* Tessellation & Parallax Occlusion Mapping
* Volumetric Lighting & Fog
* Subsurface Scattering
* Screen Space Reflections (SSR) & Ray-Traced Reflections
* High Dynamic Range (HDR)
* Nanite / Virtualized Micropolygon Geometry

Performance & Engine Tech

* Consistent Frame Pacing
* High / Uncapped Frame Rates
* Low Input Latency (NVIDIA Reflex, AMD Anti-Lag)
* Fast Asset Streaming (DirectStorage)
* Asynchronous Shader Compilation
* Dynamic Resolution Scaling
* Granular PC Graphics Settings
* Ultrawide & Multi-Monitor Support

Physics, Animation & Audio

* Inverse Kinematics (IK)
* Motion Matching & Procedural Animation
* Ragdoll & Soft-Body Physics
* Destructible Environments
* Spatial / Binaural 3D Audio
* Dynamic Audio Occlusion & Reverb
* Adaptive Haptics & Force Feedback

1. Which game: "Pitch 1, you pick rest" (Island Circuit: take off from a coastal runway, thread a course through sea cliffs and cloud against the clock, then land; lose by wrecking the plane or running out of time; fast and free)
2. Handling: you pick
3. Look: you pick
4. Challenge: you pick

**Pitch:** Lift off from a coastal runway at golden hour, thread eight gates through sea cliffs and cloud against the clock, then bring the plane home and land it.

**Genre:** flight simulator, time trial

**Controls:** W/S or up/down pitch (W or up is nose down, S or down is nose up), A/D or left/right roll, Q/E rudder, Shift/Ctrl throttle, F flaps, G landing gear, B brakes, C camera, R back to the last gate, Esc pause and settings. A gamepad works too. Pitch can be inverted. *(guessed)*

**Question:** Does a real flight model stay fun when you race it through gates?

**Hooks:** Height and speed are one store of energy. You choose where on the course to spend it.

**Intent:**

## Look and references
- Look: photoreal golden hour, a low warm sun, long cool shadows and haze over the sea. *(provisional)*
- Plane: a low-wing single-propeller aircraft of its own design, cream with a red stripe. *(guessed)*
- Palette: warm cream and red for the plane, amber for the gates, deep teal sea, ochre cliffs, dark green slopes. *(guessed)*
- Signature: the sun breaks through the cloud as you climb out of the canyon. *(guessed)*
- References: Microsoft Flight Simulator (light and weight), Pilotwings (a short graded course). Every figure drawn: no emoji, no plain circles. *(guessed)*
- View: 3D · Camera: chase, with a full cockpit on one key. *(provisional)*

## First minute
You start lined up on the runway with the engine idling. Prompts teach throttle, then pulling up at takeoff speed. You climb over the beach through gate 1. Gate 2 sits low by the water, so you dive, gain speed, and spend it climbing the cliff beyond.

## Challenge
Crosswind and turbulence start at gate 3, and gates 4 to 6 run through a canyon and cloud. A crash puts you back at the last gate with the clock still running. The landing is graded on sink rate, centreline and speed *(provisional)*.

## Core loop
- Read the next gate and choose a line
- Trade height for speed, or speed for height
- Pass the gate for time and a new restart point
- Land for a medal, then fly again to beat your best

## Goal & fail state
- Pass all eight gates and stop on the runway before time runs out. Running out of time ends the flight. Crashes cost time. *(provisional)*

## Features
- [x] Flight model: lift, drag, stall, ground effect, wind and ground roll, with assists you can switch off
- [ ] Full flight: takeoff, eight gates, graded landing, results and best time
- [x] Crosswind, turbulence, and a crash that breaks parts off the plane
- [x] Chase and cockpit cameras, working instruments, and a pilot whose arms follow the stick
- [x] Golden-hour island: PBR, HDR, ray-marched clouds and light shafts, ambient occlusion, reflections, bounce light, temporal anti-aliasing
- [x] Settings for every effect, plus upscaling, dynamic resolution and ultrawide
- [ ] 3D sound with muffling and echo, plus gamepad rumble

## Keep

## Avoid
- Copying another game's aircraft, art or interface
- Claiming a feature the browser cannot do

## Out of scope
- DLSS, DLAA, XeSS, Reflex, Anti-Lag, DirectStorage, Lumen, Nanite, hardware ray tracing, real-time path tracing: Unreal, after play
- Motion matching and ragdolls: nobody walks around
- Online play: needs a server

## Build order
1. The full slice: takeoff, gates, landing, and how you lose
2. Light, sky, sea and terrain
3. Cockpit, sound, damage and settings

---
**Kill condition:** steering still feels wrong after two rounds of tuning *(guessed)*

**Who it's for / what they feel:** someone who wants to feel fast and free in a plane that behaves like one

**Games you love / don't:** none named
