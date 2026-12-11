import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import "./styles.css";
import { configError } from "./api.js";
import Tester from "./tester/Tester.jsx";
import StudioHome from "./studio/StudioHome.jsx";
import Studio from "./studio/Studio.jsx";

function App() {
  if (configError) return <div className="fatal">{configError}</div>;
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<StudioHome />} />
        <Route path="/t/:briefId" element={<Tester />} />
        <Route path="/studio/:briefId" element={<Navigate to="brief" replace />} />
        <Route path="/studio/:briefId/:tab" element={<Studio />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}

createRoot(document.getElementById("root")).render(<App />);
