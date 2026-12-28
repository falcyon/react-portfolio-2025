"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { Project } from "@/data/projects";
import { useVideoVisibility, useVideoRetry } from "./hooks";
import { loadedMedia, requestLoad, cancelLoad, signalLoaded } from "./mediaLoadStore";
import { thumbSrc } from "./thumbSrc";
import cardStyles from "./Card.module.css";
import styles from "./WorkStage.module.css";

/** A project's thumbnail, filling the box it is put in (the Work stage's squares). Loaded through the shared queue, like the cards. */
export default function ProjectThumb({ project }: { project: Project }) {
  const isVideo = /\.(mp4|webm|ogg)$/i.test(project.thumbnail);
  const alreadyLoaded = loadedMedia.has(project.thumbnail);
  const [canLoad, setCanLoad] = useState(alreadyLoaded);
  const [loaded, setLoaded] = useState(alreadyLoaded);
  const videoRef = useRef<HTMLVideoElement>(null);
  useVideoVisibility(videoRef, isVideo && canLoad);

  useEffect(() => {
    if (alreadyLoaded) return;
    const cb = () => setCanLoad(true);
    requestLoad(cb);
    return () => cancelLoad(cb);
  }, [alreadyLoaded]);

  const done = () => { loadedMedia.add(project.thumbnail); signalLoaded(); setLoaded(true); };
  const { handleLoadedData, handleError } = useVideoRetry({
    videoRef,
    src: project.thumbnail,
    enabled: canLoad && isVideo,
    onSuccess: done,
    onGiveUp: () => { signalLoaded(); },
  });

  const [imgKey, setImgKey] = useState(0);
  const imgRetries = useRef(0);
  const onImageError = () => {
    if (imgRetries.current < 2) { imgRetries.current++; setImgKey((k) => k + 1); }
    else signalLoaded();
  };

  const cls = `${cardStyles.thumbnail} ${loaded ? cardStyles.thumbnailLoaded : ""}`;
  return (
    <span className={styles.thumbFill}>
      {canLoad && isVideo && (
        <video ref={videoRef} src={thumbSrc(project)} loop muted playsInline preload="metadata" tabIndex={-1}
          className={cls} onLoadedData={handleLoadedData} onError={handleError} />
      )}
      {canLoad && !isVideo && (
        <Image key={imgKey} src={project.thumbnail} alt={`${project.name} thumbnail`} width={project.width}
          height={project.height} className={cls} onLoad={done} onError={onImageError} />
      )}
    </span>
  );
}
