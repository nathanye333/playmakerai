# AI-Assisted Football Playbook Creator

## 1. Project Overview

Plan out a comprehensive, AI-assisted football playbook creator. Take inspiration from the Army Football Play Creator mobile app, particularly its play drawing experience, but build a modern, web-based platform with significantly more advanced playbook management and AI capabilities.

The application should be hosted on Vercel and use Supabase for authentication, database management, storage, and organization-level access control.

The initial focus is **7-on-7 flag football**, but the underlying architecture should be extensible to other formats, including 5-on-5, 6-on-6, and traditional 11-on-11 football.

The application should serve three primary purposes:

- Intuitive, highly interactive football play design.
- Collaborative playbook creation and organization.
- AI-assisted offensive and defensive strategy development.

The manual play creator should be excellent even without AI. AI should enhance the existing design workflow rather than replace it.

## 2. Interactive Play Editor

The play editor should be the centerpiece of the application. It should feel like a modern, specialized design tool for football.

### Field and Player Manipulation

- Interactive football field with yard lines, hash marks, sidelines, and line of scrimmage.
- Drag and drop players anywhere on the field.
- Support snapping to a configurable grid and precise player positioning.
- Label offensive players with customizable letters, such as X, Y, Z, H, C, and Q.
- Visually distinguish offensive and defensive players.
- Allow users to select, move, duplicate, and delete appropriate elements.
- Support undo and redo, keyboard shortcuts, zooming, and panning.
- Allow plays to be mirrored horizontally.
- Support desktop, tablet, and mobile interactions.

### Route Creation

Users should be able to assign predefined routes or create entirely custom routes.

Include a default route library containing:

- Slants, flats, outs, and ins.
- Posts, corners, and fades.
- Hooks, curls, and comebacks.
- Drags, seams, and crossing routes.
- Wheels, screens, and double moves.
- Option routes and scramble-drill routes.

Routes should support:

- Adjustable depth, angle, direction, and breakpoints.
- Freehand drawing with optional automatic smoothing.
- Point-based drawing for more precise route creation.
- Straight and curved route segments.
- Draggable control points.
- Different endpoint styles for continuing routes, sit routes, and other assignments.
- Pre-snap motion and different route timing.

Routes should be color-coded, with customizable colors and optional color coding based on receiver, assignment type, or read progression.

Saving a custom route should be extremely easy. A user should be able to draw a route, name it, and immediately add it to their personal or organizational route library.

Saved routes should be represented relative to the player's starting position so they can be reused across different formations. Users should also be able to mirror, scale, and modify saved routes.

## 3. Formations

Provide a library of predefined offensive and defensive formations.

Offensive formations should include common flag football concepts such as trips, bunch, spread, stack, doubles, empty, and balanced formations.

Users should be able to:

- Create custom formations by positioning players.
- Save a formation independently of its routes.
- Assign names and descriptions.
- Reuse formations across multiple plays.
- Adjust receiver splits and alignments.
- Mirror formations.
- Define formation variations.
- Change formations while retaining compatible player assignments where possible.

Formations, routes, and plays should be separate but interconnected reusable entities.

## 4. Defensive Coverage Designer

The application should support defensive play creation as a first-class feature, not merely as a background for offensive plays.

Users should be able to create:

- Man coverage.
- Zone coverage.
- Hybrid coverage.
- Match coverage assignments.
- Blitz and rush assignments.
- Spies, brackets, and double teams.
- Custom defensive concepts.

Defensive assignments should be visually represented using:

- Shaded coverage zones.
- Man assignment indicators.
- Rush paths.
- Drop-back paths.
- Directional arrows.
- Optional conditional assignment annotations.

Coverage zones should be adjustable in size, shape, and location.

Users should be able to save defensive formations and coverages independently, combine them into defensive plays, and overlay opposing defenses onto offensive plays for analysis.

The editor should support offensive-only, defensive-only, and combined offense-versus-defense views.

## 5. AI-Assisted Play Creation

AI should be deeply integrated into the play editor.

The AI should operate on the structured representation of a play rather than generating static images or textual descriptions alone.

It should be capable of:

- Moving players within a formation.
- Selecting or creating formations.
- Assigning existing routes.
- Designing entirely new routes.
- Adjusting route depths, angles, and breakpoints.
- Adding pre-snap motion.
- Designing defensive coverages.
- Assigning defensive responsibilities.
- Modifying existing plays.
- Generating multiple variations of a concept.
- Explaining offensive and defensive strategies.
- Identifying potential weaknesses in a play.

### AI Context

When generating or modifying a play, the AI should have access to relevant context, including:

- Current formation.
- Current player positions.
- Existing routes and assignments.
- Selected opposing defensive coverage.
- Available route library.
- Available formation library.
- Down and distance.
- Field position.
- Applicable league rules.
- User-specified strategic objectives.
- Relevant plays and terminology from the organization's playbook.

Example prompts:

- "Generate a high-low concept against this Cover 2 defense."
- "Keep the formation but create a play designed to beat man coverage."
- "Move X into a tighter split and have Y run a wheel route underneath."
- "Create three variations of this play that look identical before the snap."
- "Design a red-zone play against a defense with two deep safeties."
- "Create a defensive coverage that counters this trips formation."
- "Modify this play for third-and-short."
- "Keep the X and Z assignments unchanged, but redesign the remaining routes."

### AI Interaction Model

The AI should function as a collaborative play designer, not just a chatbot.

Users should be able to:

- Generate a play from scratch.
- Modify an existing play using natural language.
- Select individual players or routes and request targeted edits.
- Lock players or assignments that should not be changed.
- Preview proposed changes before applying them.
- Accept or reject individual changes.
- Generate alternative versions without overwriting the original.
- Undo any AI-generated modifications.

Consider an AI tool-calling architecture where the model interacts with deterministic editor operations, such as:

- `move_player`
- `assign_route`
- `create_route`
- `modify_route`
- `set_formation`
- `assign_man_coverage`
- `create_zone`
- `assign_rusher`
- `set_read_progression`
- `update_play_metadata`
- `validate_play`

AI-generated changes should pass through the same validation and editing systems as manually created plays.

The application should maintain a clear distinction between AI proposals, validated play state, and committed user changes.

## 6. Informative and Coaching Mode

Every play should have an informative mode that communicates how and why the play works.

For offensive plays, include:

- Play name and concept.
- Overall play objective.
- Quarterback read progression.
- Primary, secondary, and checkdown options.
- Pre-snap reads.
- Post-snap reads and coverage-dependent decisions.
- Receiver-specific responsibilities.
- Route timing and landmarks.
- Recommended situations.
- Coverages the play is designed to attack.
- Potential weaknesses and coaching points.

For defensive plays, include:

- Coverage objective.
- Individual defensive responsibilities.
- Communication requirements.
- Coverage rules and conditional assignments.
- Rush responsibilities.
- Offensive concepts the defense is intended to counter.
- Potential vulnerabilities.

Allow users to toggle between a clean drawing mode and an informative coaching mode.

Clicking on a player should optionally reveal their specific responsibilities. Read progressions should also be visually identifiable on the field.

AI should be able to generate coaching information based on the actual play structure, and users should be able to edit all generated information.

## 7. Play Animation and Visualization

Support an optional animated playback mode that demonstrates how a play develops after the snap.

Features should include:

- Play, pause, restart, and timeline scrubbing.
- Adjustable playback speed.
- Pre-snap motion.
- Player movement along assigned routes.
- Configurable route timing and player speed.
- Simultaneous offensive and defensive movement.
- Visualization of when different reads become available.
- Optional quarterback throw visualization.

This should initially be a deterministic visualization system rather than a full football simulation engine.

Do not present animation or AI analysis as proof that a play will succeed against a particular defense.

## 8. Playbooks and Organizations

Users should be able to create organizations representing teams, clubs, or coaching groups.

Organizations should support:

- Multiple members.
- Invitations.
- Owner, administrator, coach, and player roles.
- Role-based viewing and editing permissions.
- Shared playbooks.
- Shared formation and route libraries.
- Shared defensive coverage libraries.
- Organization-specific football terminology.

Users should also be able to maintain personal playbooks independently of organizations.

### Playbook Management

Playbooks should contain offensive and defensive plays organized through folders, categories, and tags.

Users should be able to:

- Create multiple playbooks.
- Duplicate plays across playbooks.
- Search and filter plays.
- Favorite plays.
- Create play variations.
- Archive plays.
- View revision history.
- Add coaching notes.
- Organize plays into game plans and practice scripts.

Playbooks should be easy to distribute to players without granting unnecessary editing permissions.

## 9. Situational Football and Play Metadata

Plays should support structured metadata, including:

- Offensive or defensive play type.
- Formation.
- Play concept.
- Down and distance.
- Field position.
- Red-zone or goal-line situations.
- Short, medium, or long yardage.
- Conversion situations.
- Targeted defensive coverages.
- Primary receiver.
- Difficulty of execution.
- Custom tags and coaching notes.

Users should be able to filter their playbook by these attributes.

For example, a coach should be able to quickly find all third-and-short plays from a trips formation designed to attack man coverage.

AI should be able to recommend existing plays from the playbook based on a described game situation, in addition to generating new plays.

## 10. League Rules and Configuration

Flag football rules vary significantly between leagues. Avoid hardcoding a single ruleset into the core application.

Organizations should be able to configure:

- Number of players.
- Field dimensions.
- First-down rules.
- Quarterback running restrictions.
- Center eligibility.
- Rush distance and restrictions.
- Legal motion.
- Blocking restrictions.
- Conversion rules.

The initial application should provide sensible 7-on-7 defaults while allowing organizations to customize them.

AI-generated plays should respect the selected ruleset, and the editor should surface potential rule violations.

## 11. Sharing and Exporting

Users should be able to:

- Share individual plays through links.
- Share read-only playbooks.
- Export plays as PNG, SVG, or PDF.
- Generate printable playbook documents.
- Generate compact wristband play sheets.
- Export and import structured play data.

Shared and exported plays should optionally include route colors, coaching descriptions, read progressions, and defensive overlays.

## 12. User Interface and Design Philosophy

The interface should feel like a combination of a professional football coaching tool and a modern design editor such as Figma.

A potential desktop layout includes:

- Left sidebar: playbooks, formations, routes, and coverage libraries.
- Center: interactive football field and play canvas.
- Right sidebar: selected player properties, route properties, play metadata, and coaching information.
- Top toolbar: editor tools, undo/redo, save, view modes, and playback.
- Collapsible AI panel: natural-language play creation, contextual edits, and proposed changes.

Prioritize:

- Fast play creation with minimal clicks.
- Clean, uncluttered field visualization.
- Immediate visual feedback.
- Smooth drawing and dragging interactions.
- Discoverable controls.
- Consistent football terminology.
- Easy reuse of existing assets.
- A responsive, touch-friendly interface.

Avoid making the application feel like a generic CRUD dashboard or chatbot with a football field attached.

## 13. Technical Architecture

Use the following as the initial technology direction:

- Next.js and TypeScript.
- Vercel for hosting and deployment.
- Supabase PostgreSQL for persistent data.
- Supabase Auth for authentication.
- Supabase Storage for exported assets and other files.
- Supabase Row Level Security for organization and playbook permissions.
- A suitable interactive vector or canvas-based rendering library.
- Structured LLM outputs and tool calling for AI capabilities.

Evaluate the appropriate rendering technology, including SVG, Canvas, Konva, and other suitable alternatives, based on editing performance, route geometry, touch support, animation, and export capabilities.

Design a canonical, serializable play representation containing:

- Field configuration.
- Player identities and positions.
- Offensive assignments.
- Defensive assignments.
- Route geometry.
- Coverage geometry.
- Timing information.
- Read progressions.
- Play metadata.
- Coaching annotations.

Store positions in field-relative coordinates rather than screen pixels.

The manual editor, AI system, animation engine, and export system should all consume the same canonical play representation.

Consider a command-based editing architecture to support undo/redo, AI modifications, revision history, and future real-time collaboration.

Implement autosaving, schema versioning, authorization, server-side validation, and robust handling of concurrent or conflicting edits.

Keep the football domain logic independent of the UI and AI provider wherever possible.

## 14. Development Priorities

Do not attempt to implement every feature simultaneously.

Structure development into phases:

**Phase 1 — Core Editor**
- Interactive football field.
- Player positioning.
- Formations.
- Route drawing and editing.
- Reusable route library.
- Play creation and persistence.
- Undo/redo.

**Phase 2 — Playbook Platform**
- Authentication.
- Personal playbooks.
- Organizations and permissions.
- Shared libraries.
- Play metadata, search, and filtering.

**Phase 3 — Defensive Design**
- Defensive formations.
- Man and zone assignments.
- Custom coverage design.
- Offensive and defensive overlays.

**Phase 4 — AI Integration**
- Structured play generation.
- Contextual modifications.
- Coverage-aware generation.
- AI-generated coaching information.
- Previewing and validating AI changes.

**Phase 5 — Advanced Coaching Tools**
- Animated playback.
- Situational play recommendations.
- Game plans and practice scripts.
- Sharing and exports.
- Advanced collaboration.

## 15. Expected Planning Deliverables

Before implementing the application, produce a comprehensive product and technical design plan that includes:

1. Product requirements and scope.
2. Core user journeys.
3. Application layout and page structure.
4. Editor interaction design.
5. Frontend architecture and rendering technology selection.
6. Canonical play data model with TypeScript interfaces and example play representations.
7. Supabase database schema and relationships.
8. Authentication and authorization architecture.
9. AI orchestration architecture and tool definitions.
10. Route geometry and coverage representation.
11. State management, undo/redo, and persistence strategy.
12. API design.
13. Testing and validation strategy.
14. Recommended repository structure.
15. Phased implementation roadmap with dependencies and acceptance criteria.

Challenge unnecessary complexity, identify important architectural tradeoffs, and recommend pragmatic alternatives where appropriate.

Do not begin implementing until the architecture and core interaction model have been clearly established.

The ultimate goal is to build a professional-quality football playbook platform where coaches and players can design, understand, organize, share, and improve football plays, with AI acting as an intelligent collaborative assistant throughout the process.