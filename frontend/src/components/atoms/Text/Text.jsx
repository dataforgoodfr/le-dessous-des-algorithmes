import styles from "./Text.module.css";

export default function Text({ as: Tag = "p", muted = false, children, className = "" }) {
  return <Tag className={`${styles.root} ${muted ? styles.muted : ""} ${className}`}>{children}</Tag>;
}
