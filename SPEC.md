# SpeakSharp - Specification

## Updated Project Overview
- **Type**: Single-page web application
- **Core functionality**: Complete interview practice system with Write → Speak → Final Score flow
- **Target users**: Job seekers practicing for interviews

## Interview Flow
1. **Start Interview**: User clicks "Start Interview" to begin with a set of questions
2. **Question Display**: Show one question at a time with progress indicator
3. **Step 1 - Write**: User types written answer first
4. **Step 2 - Speak**: After submitting written answer, user records spoken answer
5. **Next Question**: Move to next question after both modes completed
6. **Final Score**: After all questions, show overall score based on all answers

## UI/UX Specification

### Layout Structure
- **Header**: Logo, title, progress bar, total score display
- **Main Area**:
  - Question display panel
  - Step indicator (Write → Speak → Done)
  - Input area (text editor or speech-to-text)
  - Final results panel
- **Footer**: Navigation buttons

### Visual Design
- **Color Palette**: Same as before
- **Typography**: JetBrains Mono
- **Progress indicator**: Shows current question # / total

### Components
1. **Start Screen**: Welcome message, start button
2. **Question Card**: Question text, category, progress
3. **Step Indicator**: Shows Write/Speak/Complete status for current question
4. **Write Panel**: Textarea with word count
5. **Speak Panel**: Record button, transcript display
6. **Navigation**: "Next Question" button (only active after both write+speak)
7. **Final Score Panel**: Overall score, per-question breakdown

## Functionality Specification

### Interview Session
- 5 random questions per interview session
- Each question requires BOTH text and speech answer
- Cannot skip to next question without completing both
- Can go back to previous questions

### Scoring
- Each answer analyzed for: Clarity, Efficiency, Grammar
- Final score = average of all question scores
- Display individual question scores + overall score

### Data Persistence
- Save interview sessions to localStorage
- View past interview results
