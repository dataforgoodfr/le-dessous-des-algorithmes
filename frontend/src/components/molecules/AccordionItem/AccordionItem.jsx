import Icon from "../../atoms/Icon";
import Text from "../../atoms/Text";
import styles from "./AccordionItem.module.css";

// <details> natif : accessible au clavier sans JS
export default function AccordionItem({ title, children }) {
  return (
    <details className={styles.root}>
      <summary className={styles.summary}>
        <span>{title}</span>
        <Icon name="chevron" className={styles.icon} />
      </summary>
      <div className={styles.content}>
        {typeof children === "string" ? <Text>{children}</Text> : children}
      </div>
    </details>
  );
}
