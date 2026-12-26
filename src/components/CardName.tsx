import { Fragment } from "react";
import cardStyles from "./Card.module.css";

/** A card's project name. The "|" between client and product is set in the regular weight. */
export default function CardName({ name }: { name: string }) {
  return (
    <span className={cardStyles.cardName} data-vt-title>
      {name.split("|").map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={cardStyles.cardNamePipe}>|</span>}
          {part}
        </Fragment>
      ))}
    </span>
  );
}
