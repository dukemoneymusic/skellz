@import "tailwindcss";

/* Skellz power slider — neon gradient track with a bold glowing thumb so it
   reads clearly even at the very bottom of the range (the softest shots). */
.skellz-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 10px;
  border-radius: 9999px;
  background: linear-gradient(90deg, #38f5ff 0%, #facc15 55%, #ff4d7d 100%);
  outline: none;
  touch-action: none;
}

.skellz-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  background: #ffffff;
  border: 3px solid #22d3ee;
  box-shadow: 0 0 12px rgba(56, 245, 255, 0.9);
  cursor: pointer;
}

.skellz-slider::-moz-range-thumb {
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  background: #ffffff;
  border: 3px solid #22d3ee;
  box-shadow: 0 0 12px rgba(56, 245, 255, 0.9);
  cursor: pointer;
}

.skellz-slider::-moz-range-track {
  height: 10px;
  border-radius: 9999px;
  background: linear-gradient(90deg, #38f5ff 0%, #facc15 55%, #ff4d7d 100%);
}
