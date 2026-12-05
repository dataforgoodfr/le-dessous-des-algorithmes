import { useEffect, useState } from "react";

/**
 * Renvoie l'id de la section actuellement au milieu de l'écran
 * @param {string[]} ids - les id des sections à surveiller
 */
export default function useActiveSection(ids) {
  const [activeId, setActiveId] = useState(null);
  const idsKey = ids.join(",");

  useEffect(() => {
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        });
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );

    sections.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, [idsKey]);

  return activeId;
}