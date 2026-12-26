"use client";

import HomeHang from "./home/HomeHang";
import ThumbnailPreloader from "./ThumbnailPreloader";
import PagePreloader from "./PagePreloader";
import { projectsArray } from "../data/projects";
import styles from "./Landing.module.css";

export default function Landing() {
  return (
    <div className={styles.landingContainer}>
      <PagePreloader />
      <HomeHang />
      <ThumbnailPreloader projects={projectsArray} />
    </div>
  );
}
