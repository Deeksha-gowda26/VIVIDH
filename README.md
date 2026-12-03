# VIVIDH

An artisan marketplace web app built with **React + Vite** (frontend) and **Node.js / Express** (backend), together with Jupyter notebooks for speech recognition and machine translation.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your own values.
3. Start the backend (runs on port 5000):
   ```bash
   node server.js
   ```
4. In another terminal, start the frontend:
   ```bash
   npm run dev
   ```

The backend stores data in `database.json`, which is created automatically on first use and is not committed to the repo.

## Notebooks

- `Speech_Recognition_FineTuned.ipynb`, `Speech_Recognition_Test.ipynb` - speech recognition
- `VIVIDH_Machine_Translation_*.ipynb` - machine translation
- `patil_edit (1).ipynb`

To run the notebooks that use Hugging Face, add your own token where `login(token=...)` is called.
