import styles from "./Link.module.css";

export default function Link(
    {
        href,
        external = false,
        children,
        className = "",
        ...props
    }
) {
    const ext = external ? { target: "_blank", rel: "noopener noreferrer" } : {};
    return (
        <a href={href} className={`${styles.root} ${className}`} {...ext} {...props}>
            {children}
        </a>
    );
}
