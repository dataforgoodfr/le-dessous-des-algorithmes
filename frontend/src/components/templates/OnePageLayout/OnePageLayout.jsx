import styles from "./OnePageLayout.module.css";

// Header + zone de blocs + Footer. Ne connaît pas le contenu.
export default function OnePageLayout({ header, footer, children }) {
  return (
    <div id="top" className={styles.root}>
      {header}
      <main className={styles.main}>{children}</main>
      {footer}
    </div>
  );
}
