import { useEffect, useRef } from "react";
import * as THREE from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import SceneInit from "./lib/SceneInit";
import { DIM_MATERIAL, useDimColor } from "./lib/dimMaterial";
import {
  RIPA_ALTURA,
  RIPA_LARGURA,
  getNiveisPrateleiras,
  getNumApoiosCentrais,
} from "./App";

const BOX_MATERIAL = new THREE.MeshStandardMaterial({
  color: 0x92400e,
  roughness: 0.6,
  metalness: 0.1,
});

const EDGE_MATERIAL = new THREE.LineBasicMaterial({ color: 0x1a0a03 });

const disposeObject = (object) => {
  object.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }

    const materials = Array.isArray(child.material)
      ? child.material
      : child.material
        ? [child.material]
        : [];

    materials.forEach((material) => {
      if (material.map) {
        material.map.dispose();
      }

      if (material !== BOX_MATERIAL && material !== EDGE_MATERIAL && material !== DIM_MATERIAL) {
        material.dispose();
      }
    });
  });
};

function Shelf3D({
  width = 70,
  height = 80,
  depth = 50,
  shelves = 3,
  slatsPerShelf = 6,
  spacePerShelf,
  pernasLateral = true,
  reforcada = false,
}) {
  const sceneRef = useRef(null);
  const modelGroupRef = useRef(null);
  const exportHandlerRef = useRef(null);
  useDimColor(sceneRef);

  useEffect(() => {
    if (sceneRef.current) {
      return undefined;
    }

    const scene = new SceneInit("myThreeJsCanvas");
    scene.initialize();

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(500, 500, 500);
    scene.scene.add(directionalLight);

    const softLight = new THREE.PointLight(0xfff3c7, 0.4);
    softLight.position.set(-200, 300, 0);
    scene.scene.add(softLight);

    sceneRef.current = scene;

    return () => {
      const exportBtn = document.getElementById("button");

      if (exportBtn && exportHandlerRef.current) {
        exportBtn.removeEventListener("click", exportHandlerRef.current);
      }

      if (modelGroupRef.current) {
        scene.scene.remove(modelGroupRef.current);
        disposeObject(modelGroupRef.current);
        modelGroupRef.current = null;
      }

      scene.destroy();
      sceneRef.current = null;
      exportHandlerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const sceneObject = sceneRef.current;

    if (!sceneObject) {
      return undefined;
    }

    if (modelGroupRef.current) {
      sceneObject.scene.remove(modelGroupRef.current);
      disposeObject(modelGroupRef.current);
    }

    const modelGroup = new THREE.Group();
    modelGroupRef.current = modelGroup;
    sceneObject.scene.add(modelGroup);

    const addMeshWithEdges = (geometry, position) => {
      const mesh = new THREE.Mesh(geometry, BOX_MATERIAL);
      mesh.position.set(...position);
      modelGroup.add(mesh);

      const edges = new THREE.EdgesGeometry(geometry);
      const line = new THREE.LineSegments(edges, EDGE_MATERIAL);
      line.position.set(...position);
      modelGroup.add(line);
    };

    const numApoiosCentrais = getNumApoiosCentrais(width);
    // Prateleira 0 fica em y = 0 (centro das ripas); o pé das pernas fica
    // alturaBase abaixo. As pernas terminam rente ao tampo da última.
    const niveis = getNiveisPrateleiras({ height, spacePerShelf });
    const alturaBase = niveis[0] - RIPA_ALTURA / 2;
    const yAndar = (andar) => niveis[andar] - niveis[0];
    const apoiosZ = Array.from({ length: numApoiosCentrais }, (_, index) => {
      const i = index + 1;
      return -width / 2 + (width * i) / (numApoiosCentrais + 1);
    });

    // Espessura da perna: lateral = face larga voltada para o lado (atual);
    // frente/fundo = perna rotacionada 90°, face larga voltada para frente/fundo.
    const legDepthThickness = pernasLateral ? RIPA_LARGURA : RIPA_ALTURA;
    const legWidthThickness = pernasLateral ? RIPA_ALTURA : RIPA_LARGURA;

    // Lateral: perna encostada (flush) na quina nos dois eixos. Frente e fundo:
    // sai para fora em profundidade (mesmo passo dos apoios centrais) e entra
    // para dentro em largura, na mesma medida.
    const legFrontX = pernasLateral
      ? depth / 2 - legDepthThickness / 2
      : depth / 2 + RIPA_ALTURA / 2;
    const legBackX = pernasLateral
      ? -depth / 2 + legDepthThickness / 2
      : -depth / 2 - RIPA_ALTURA / 2;
    const legRightZ = pernasLateral
      ? width / 2 - legWidthThickness / 2
      : width / 2 - legWidthThickness / 2 - RIPA_ALTURA;
    const legLeftZ = pernasLateral
      ? -width / 2 + legWidthThickness / 2
      : -width / 2 + legWidthThickness / 2 + RIPA_ALTURA;

    const addBasePrateleira = (andar = 1) => {
      const geometry = new THREE.BoxGeometry(depth, RIPA_ALTURA, RIPA_LARGURA);
      const z = width / 2 - RIPA_LARGURA;

      addMeshWithEdges(geometry, [0, -RIPA_ALTURA + yAndar(andar), z]);
      addMeshWithEdges(geometry, [0, -RIPA_ALTURA + yAndar(andar), -z]);

      apoiosZ.forEach((apoioZ) => {
        addMeshWithEdges(geometry, [0, -RIPA_ALTURA + yAndar(andar), apoioZ]);
      });
    };

    const addPes = () => {
      const geometry = new THREE.BoxGeometry(legDepthThickness, height, legWidthThickness);
      const positions = [
        [legBackX, height / 2 - alturaBase, legRightZ],
        [legBackX, height / 2 - alturaBase, legLeftZ],
        [legFrontX, height / 2 - alturaBase, legLeftZ],
        [legFrontX, height / 2 - alturaBase, legRightZ],
      ];

      positions.forEach((position) => addMeshWithEdges(geometry, position));
    };

    const addApoiosCentrais = () => {
      const geometry = new THREE.BoxGeometry(RIPA_ALTURA, height, RIPA_LARGURA);

      apoiosZ.forEach((z) => {
        addMeshWithEdges(geometry, [-depth / 2 - RIPA_ALTURA / 2, height / 2 - alturaBase, z]);
        addMeshWithEdges(geometry, [depth / 2 + RIPA_ALTURA / 2, height / 2 - alturaBase, z]);
      });
    };

    const addPrateleiras = () => {
      const geometry = new THREE.BoxGeometry(
        RIPA_LARGURA,
        RIPA_ALTURA,
        width - RIPA_LARGURA
      );
      const usableGap = Math.max(depth - slatsPerShelf * RIPA_LARGURA, 0);
      const gap = slatsPerShelf > 1 ? usableGap / (slatsPerShelf - 1) : 0;

      for (let shelfIndex = 0; shelfIndex < niveis.length; shelfIndex += 1) {
        for (let slatIndex = 0; slatIndex < slatsPerShelf; slatIndex += 1) {
          addMeshWithEdges(geometry, [
            -depth / 2 + RIPA_LARGURA / 2 + slatIndex * (gap + RIPA_LARGURA),
            yAndar(shelfIndex),
            0,
          ]);
        }

        addBasePrateleira(shelfIndex);
      }
    };

    // Vigas em pé sob as travessas, na frente e no fundo de cada andar,
    // aparafusadas nas pernas, e uma travessa no meio de cada vão apoiada nas
    // vigas (sem perna), segurando as ripas no meio do vão.
    const addReforco = () => {
      const vigaGeometry = new THREE.BoxGeometry(RIPA_ALTURA, RIPA_LARGURA, width - RIPA_LARGURA);
      const travessaGeometry = new THREE.BoxGeometry(depth, RIPA_ALTURA, RIPA_LARGURA);
      const x = depth / 2 - RIPA_ALTURA / 2;
      const bordas = [-width / 2, ...apoiosZ, width / 2];
      const meiosZ = bordas.slice(1).map((z, i) => (bordas[i] + z) / 2);

      for (let andar = 0; andar < niveis.length; andar += 1) {
        const y = yAndar(andar) - RIPA_ALTURA * 1.5 - RIPA_LARGURA / 2;
        addMeshWithEdges(vigaGeometry, [x, y, 0]);
        addMeshWithEdges(vigaGeometry, [-x, y, 0]);

        meiosZ.forEach((z) => {
          addMeshWithEdges(travessaGeometry, [0, -RIPA_ALTURA + yAndar(andar), z]);
        });
      }
    };

    const createTextSprite = (text, scaleFactor) => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      canvas.width = 256;
      canvas.height = 64;

      ctx.fillStyle = "#1e293b";
      ctx.roundRect(0, 0, 256, 64, 10);
      ctx.fill();
      ctx.font = "bold 36px Outfit, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 128, 32);

      const texture = new THREE.CanvasTexture(canvas);
      const material = new THREE.SpriteMaterial({ map: texture, depthTest: false });
      const sprite = new THREE.Sprite(material);
      const spriteScale = 16 * scaleFactor;
      sprite.scale.set(spriteScale, spriteScale * 0.25, 1);

      return sprite;
    };

    const addRod = (start, end, lineRadius) => {
      const s = new THREE.Vector3(...start);
      const e = new THREE.Vector3(...end);
      const dir = new THREE.Vector3().subVectors(e, s);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);
      const geometry = new THREE.CylinderGeometry(lineRadius, lineRadius, len, 6);
      const mesh = new THREE.Mesh(geometry, DIM_MATERIAL);

      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.normalize()
      );
      modelGroup.add(mesh);
    };

    const addDimensionLine = (start, end, label, scaleFactor, lineRadius) => {
      addRod(start, end, lineRadius);

      const dir = new THREE.Vector3(...end)
        .sub(new THREE.Vector3(...start))
        .normalize();
      const tickSize = 3 * scaleFactor;
      const up = new THREE.Vector3(0, 1, 0);
      let perp = new THREE.Vector3().crossVectors(dir, up).normalize();

      if (perp.length() < 0.1) {
        perp = new THREE.Vector3()
          .crossVectors(dir, new THREE.Vector3(1, 0, 0))
          .normalize();
      }

      [new THREE.Vector3(...start), new THREE.Vector3(...end)].forEach((point) => {
        const t1 = point.clone().add(perp.clone().multiplyScalar(tickSize));
        const t2 = point.clone().add(perp.clone().multiplyScalar(-tickSize));
        addRod([t1.x, t1.y, t1.z], [t2.x, t2.y, t2.z], lineRadius);
      });

      const mid = new THREE.Vector3(...start)
        .add(new THREE.Vector3(...end))
        .multiplyScalar(0.5);
      const sprite = createTextSprite(label, scaleFactor);
      sprite.position.copy(mid);
      modelGroup.add(sprite);
    };

    addPrateleiras();
    addPes();
    addApoiosCentrais();
    if (reforcada) addReforco();

    const box = new THREE.Box3().setFromObject(modelGroup);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const scaleFactor = maxDim / 60;
    const offset = 8 * scaleFactor;
    const lineRadius = 0.3 * scaleFactor;
    const totalHeight = size.y + offset * 2 + 10;
    const totalWidth = (size.x + size.z) * 0.7 + offset * 2 + 10;

    const legBottom = -alturaBase;
    const legTop = height - alturaBase;
    const frontX = depth / 2;
    const rightZ = width / 2;
    const leftZ = -width / 2;
    const backX = -depth / 2;

    addDimensionLine(
      [frontX + offset, legBottom, rightZ + offset],
      [frontX + offset, legTop, rightZ + offset],
      `${height} cm`,
      scaleFactor,
      lineRadius
    );
    addDimensionLine(
      [frontX + offset, legBottom - offset, leftZ],
      [frontX + offset, legBottom - offset, rightZ],
      `${width} cm`,
      scaleFactor,
      lineRadius
    );
    addDimensionLine(
      [backX, legBottom - offset, rightZ + offset],
      [frontX, legBottom - offset, rightZ + offset],
      `${depth} cm`,
      scaleFactor,
      lineRadius
    );

    // Centraliza no conjunto com as linhas de medida (que ficam abaixo do
    // modelo), senão o enquadramento padrão corta as de baixo.
    new THREE.Box3().setFromObject(modelGroup).getCenter(center);

    const fovRad = sceneObject.camera.fov * (Math.PI / 180);
    const aspect = sceneObject.camera.aspect;
    const distForHeight = totalHeight / (2 * Math.tan(fovRad / 2));
    const distForWidth = totalWidth / (2 * Math.tan(fovRad / 2) * aspect);
    const fitDist = Math.max(distForHeight, distForWidth) * 1.15;
    const camDir = new THREE.Vector3(1, 0.4, 1).normalize();

    sceneObject.camera.position.set(
      center.x + camDir.x * fitDist,
      center.y + camDir.y * fitDist,
      center.z + camDir.z * fitDist
    );
    sceneObject.camera.lookAt(center);
    sceneObject.controls.target.copy(center);
    sceneObject.controls.update();
    sceneObject.render();

    const exportBtn = document.getElementById("button");

    if (exportBtn && exportHandlerRef.current) {
      exportBtn.removeEventListener("click", exportHandlerRef.current);
    }

    const handleExport = () => {
      const exporter = new STLExporter();
      const stlString = exporter.parse(modelGroup);
      const blob = new Blob([stlString], { type: "text/plain" });
      const link = document.createElement("a");

      link.href = URL.createObjectURL(blob);
      link.download = reforcada ? "estante-pinus-reforcada.stl" : "estante-pinus.stl";
      link.click();
      URL.revokeObjectURL(link.href);
    };

    exportHandlerRef.current = handleExport;
    exportBtn?.addEventListener("click", handleExport);

    return () => {
      exportBtn?.removeEventListener("click", handleExport);
    };
  }, [width, height, depth, shelves, slatsPerShelf, spacePerShelf, pernasLateral, reforcada]);

  return (
    <div className="w-full h-full relative">
      <canvas id="myThreeJsCanvas" className="w-full h-full block" />
    </div>
  );
}

export default Shelf3D;
