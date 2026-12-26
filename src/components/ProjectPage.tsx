import React, { Fragment } from "react";
import Image from "next/image";
import styles from "./ProjectPage.module.css";
import UnderConstruction from "./UnderConstruction";
import CloseButton from "./CloseButton";
import PagePreloader from "./PagePreloader";
import SectionReveal from "./SectionReveal";
import ResponsiveVideo from "./ResponsiveVideo";
import ExternalIcon from "./ExternalIcon";
import { HIDDEN_TAGS } from "@/data/groups";

/** A paragraph of copy. "[words](https://…)" becomes a link that opens in a new tab. */
function renderText(text: string) {
    const parts = text.split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g);
    return parts.map((part, i) => {
        const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        return link ? <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a> : part;
    });
}

interface Section {
    type: "text" | "image" | "video" | "youtube" | "heading" | "placeholder";
    size: "h" | "f" | "t" | "t2" | "q" | "s";
    label?: string;
    text?: string[];
    facts?: { label: string; text: string }[];
    note?: string;
    src?: string;
    // the picture's or film's real size (documentation/scripts/media_dims.py), so the page keeps its place before it loads
    width?: number;
    height?: number;
    alt?: string;
    style?: string;
    controls?: boolean;
    poster?: string;
    /** a YouTube film shown from YouTube itself, for work that is someone else's: the id in its address */
    id?: string;
}

interface Exhibition {
    venue: string;
    location: string;
    year: string;
    href?: string;
    // "hackathon": the work was built there, it was not shown there
    kind?: string;
}

interface Credit {
    name: string;
    role: string;
    url: string;
}

interface ProjectProps {
    project: {
        name: string;
        tags: string[];
        description: string;
        year: number;
        interactiveUrl?: string;
        githubUrl?: string;
        credits?: Credit[];
        content: {
            sections: Section[];
        }[];
    };
    exhibitions?: Exhibition[];
}

export default function ProjectPage({ project, exhibitions }: ProjectProps) {

    const hasContent = project.content && project.content.length > 0;
    const sourceUrl = project.githubUrl
        ?? (project.interactiveUrl?.includes("editor.p5js.org")
            ? project.interactiveUrl.replace("/full/", "/sketches/")
            : null);

    return (
        <>
            <PagePreloader />
            <SectionReveal />
            <div className={styles.projectPageDiv} data-reveal-root>
                <CloseButton />
                <div className={styles.projectHeader}>
                    <div className={styles.headerText}>
                        {/* the year as its card sets it */}
                        <p className={styles.year}><span data-vt-year>{project.year}</span></p>
                        {/* The name as its card shows it: capitals, with the "|" in the regular weight */}
                        <h1 data-vt-title>
                            {project.name.split("|").map((part, i) => (
                                <Fragment key={i}>
                                    {i > 0 && <span className={styles.namePipe}>|</span>}
                                    {part}
                                </Fragment>
                            ))}
                        </h1>
                        <h2 data-vt-desc>{project.description}</h2>
                        {/* the tags, red like the blocks on Work that travel here */}
                        <div className={styles.tagsContainer}>
                            {project.tags.filter((tag) => !HIDDEN_TAGS.has(tag)).map((tag, index) => (
                                <span key={index} className={styles.tag} data-vt-tag={tag}>{tag}</span>
                            ))}
                        </div>
                        {(project.interactiveUrl || sourceUrl) && (
                            <div className={styles.projectLinks} data-reveal>
                                {project.interactiveUrl && (
                                    <a
                                        href={project.interactiveUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.interactiveLink}
                                    >
                                        Try Interactive Version <ExternalIcon className={styles.linkIcon} />
                                    </a>
                                )}
                                {sourceUrl && (
                                    <a
                                        href={sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.interactiveLink}
                                    >
                                        View Source <ExternalIcon className={styles.linkIcon} />
                                    </a>
                                )}
                            </div>
                        )}
                        {[
                            { label: "Exhibited at", list: (exhibitions ?? []).filter((ex) => ex.kind !== "hackathon") },
                            { label: "Built at", list: (exhibitions ?? []).filter((ex) => ex.kind === "hackathon") },
                        ].map(({ label, list }) => list.length > 0 && (
                            <div key={label} className={styles.exhibitions} data-reveal>
                                <span className={styles.exhibitionsLabel}>{label}</span>
                                {list.map((ex, i) => ex.href ? (
                                    <a
                                        key={i}
                                        href={ex.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.exhibition}
                                    >
                                        {ex.venue}, {ex.location} ({ex.year})
                                    </a>
                                ) : (
                                    <span key={i} className={styles.exhibition}>
                                        {ex.venue}, {ex.location} ({ex.year})
                                    </span>
                                ))}
                            </div>
                        ))}
                        {project.credits && project.credits.length > 0 && (
                            <div className={styles.credits} data-reveal>
                                <span className={styles.creditsLabel}>Credits</span>
                                {project.credits.map((credit, i) => (
                                    <a
                                        key={i}
                                        href={credit.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.credit}
                                    >
                                        {credit.name} <span className={styles.creditRole}>({credit.role})</span>
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className={styles.contentContainer}>
                    {hasContent ? (
                        project.content?.map((sectionGroup, index) => (
                            <div key={index} className={styles.sectionGroup} data-reveal-group style={{ "--i": index } as React.CSSProperties}>
                                {sectionGroup.sections.map((section, idx) => {
                                    switch (section.type) {
                                        case "text":
                                            return (
                                                <div key={idx} className={`${styles[section.size]} ${styles.textSection}`}>
                                                    {section.label && <h4>{section.label}</h4>}
                                                    {section.facts?.map((fact, fIndex) => (
                                                        <div key={fIndex} className={styles.fact}>
                                                            <h4>{fact.label}</h4>
                                                            <p>{renderText(fact.text)}</p>
                                                        </div>
                                                    ))}
                                                    {section.text?.map((paragraph, pIndex) => (
                                                        <p key={pIndex}>{renderText(paragraph)}</p>
                                                    ))}
                                                    {section.note && <p className={styles.note}>{section.note}</p>}
                                                </div>
                                            );
                                        case "image":
                                            return (
                                                <div key={idx} className={`${styles[section.size]} ${styles.imageSection}`}>
                                                    <div className={styles.frame}>
                                                    <Image
                                                        src={section.src || ""}
                                                        alt={section.alt ?? ""}
                                                        width={1200}
                                                        height={section.width && section.height ? Math.round((1200 * section.height) / section.width) : 800}
                                                        className={styles.image}
                                                        style={section.style ? Object.fromEntries(section.style.split(";").filter(Boolean).map(s => { const [k, v] = s.split(":").map(x => x.trim()); return [k, v]; })) : undefined}
                                                    />
                                                    </div>
                                                </div>
                                            );
                                        case "video":
                                            return (
                                                <div key={idx} className={`${styles[section.size]} ${styles.videoSection}`}>
                                                    <div className={styles.frame}><ResponsiveVideo src={section.src || ""} controls={section.controls} poster={section.poster} aspect={section.width && section.height ? `${section.width} / ${section.height}` : undefined} /></div>
                                                </div>
                                            );
                                        case "youtube":
                                            // Someone else's film is played from where they published it, with their name on it
                                            return (
                                                <div key={idx} className={`${styles[section.size]} ${styles.videoSection}`}>
                                                    <div className={styles.frame}>
                                                        <iframe
                                                            className={styles.embed}
                                                            src={`https://www.youtube-nocookie.com/embed/${section.id}?rel=0`}
                                                            title={section.alt ?? "A film on YouTube"}
                                                            loading="lazy"
                                                            allow="encrypted-media; picture-in-picture; fullscreen"
                                                            referrerPolicy="strict-origin-when-cross-origin"
                                                            allowFullScreen
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        case "placeholder":
                                            return (
                                                <div key={idx} className={`${styles[section.size]} ${styles.placeholderSection}`}>
                                                    <div className={styles.placeholder} role="img" aria-label={section.alt ?? "Image to come"} />
                                                </div>
                                            );
                                        case "heading":
                                            return (
                                                <div key={idx} className={`${styles.f} ${styles.headingSection}`}>
                                                    <h3>{section.text?.[0]}</h3>
                                                </div>
                                            );
                                        default:
                                            return null;
                                    }
                                })}

                            </div>
                        ))
                    ) : (
                        <UnderConstruction />
                    )}
                </div>
                <div className={styles.endOfPage}>
                    <hr />
                </div>


            </div>
        </>
    );
}
