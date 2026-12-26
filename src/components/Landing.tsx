"use client";

import HomeHang from "./home/HomeHang";
import NewsSection from "./NewsSection";
import ThumbnailPreloader from "./ThumbnailPreloader";
import PagePreloader from "./PagePreloader";
import { projectsArray } from "../data/projects";
import newsItems from "../content/news.json";
import styles from "./Landing.module.css";

export default function Landing() {
  return (
    <div className={styles.landingContainer}>
      <PagePreloader />
      <HomeHang />
      <NewsSection items={newsItems} />
      <ThumbnailPreloader projects={projectsArray} />
    </div>
  );
}
