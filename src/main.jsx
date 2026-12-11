import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import "./styles.css";
import { configError } from "./api.js";
import Viewer from "./viewer/Viewer.jsx";
import StudioHome from "./studio/StudioHome.jsx";
import Studio from "./studio/Studio.jsx";

function App() {
  if (configError) return <div className="fatal">{configError}</div>;
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<StudioHome />} />
        <Route path="/v/:studyId" element={<Viewer />} />
        <Route path="/studio/:studyId" element={<Navigate to="brief" replace />} />
        <Route path="/studio/:studyId/:tab" element={<Studio />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}

createRoot(document.getElementById("root")).render(<App />);
