import styles from "./Button.module.css";

export default function Button({ variant = "primary", children, className = "", ...props }) {
  return (
    <button className={`${styles.root} ${styles[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}
