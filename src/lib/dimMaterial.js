import { useEffect } from "react";
import * as THREE from "three";

// Linhas de medida: escuras no tema claro, claras no tema escuro.
const COR_TEMA_CLARO = 0x444444;
const COR_TEMA_ESCURO = 0xd6d3d1;

const temaEscuro = () => document.documentElement.classList.contains("dark");

export const DIM_MATERIAL = new THREE.MeshBasicMaterial({
  color: temaEscuro() ? COR_TEMA_ESCURO : COR_TEMA_CLARO,
});

// O tema é a classe "dark" no <html> (useDarkMode). A cena só redesenha sob
// demanda, então ao trocar o tema a cor muda e a cena é redesenhada.
export const useDimColor = (sceneRef) => {
  useEffect(() => {
    const atualizar = () => {
      DIM_MATERIAL.color.setHex(temaEscuro() ? COR_TEMA_ESCURO : COR_TEMA_CLARO);
      sceneRef.current?.render();
    };
    atualizar();
    const observer = new MutationObserver(atualizar);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [sceneRef]);
};
