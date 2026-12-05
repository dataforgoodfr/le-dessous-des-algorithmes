import styles from "./Heading.module.css";

export default function Heading({ level = 2, children, className = "" }) {
  const Tag = `h${level}`;
  return <Tag className={`${styles.root} ${styles[`h${level}`]} ${className}`}>{children}</Tag>;
}
