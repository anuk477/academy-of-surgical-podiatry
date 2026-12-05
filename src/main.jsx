import React from "react";
import { createRoot } from "react-dom/client";
import AcademyPage from "./AcademyPage.jsx";
import "./styles.css";
import "./academy-page.css";
import "./specification.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode><AcademyPage /></React.StrictMode>,
);
