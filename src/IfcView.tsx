import { useEffect, useRef, useState } from "react";
import * as IFC from "web-ifc";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Box, RotateCcw, LoaderCircle } from "lucide-react";
import { readElements } from "@kijun/checks/ifc";
import type { ElementData } from "@kijun/checks";
let engine: Promise<IFC.IfcAPI> | undefined;
function getEngine() {
  return (engine ??= (async () => {
    const api = new IFC.IfcAPI();
    api.SetWasmPath("/wasm/", true);
    await api.Init(undefined, true);
    return api;
  })());
}
export default function IfcView({
  file,
  selected,
  select,
  onData,
  en,
}: {
  file: File | null;
  selected: number | null;
  select: (id: number) => void;
  onData: (e: ElementData[]) => void;
  en: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    highlight = useRef<(v: number | null) => void>(() => {}),
    reset = useRef(() => {}),
    selection = useRef(selected),
    pick = useRef(select);
  selection.current = selected;
  pick.current = select;
  const [state, setState] = useState("loading");
  useEffect(() => {
    let dead = false,
      dispose = () => {};
    setState("loading");
    const el = host.current!;
    void (async () => {
      const bytes = file
        ? await file.arrayBuffer()
        : await (await fetch("/fixtures/house-01.ifc")).arrayBuffer();
      if (
        !new TextDecoder()
          .decode(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 150)))
          .includes("ISO-10303-21")
      )
        throw Error("IFC STEP ファイルを選択してください");
      const api = await getEngine();
      if (dead) return;
      const m = api.OpenModel(new Uint8Array(bytes), {
        COORDINATE_TO_ORIGIN: true,
      });
      if (m < 0) throw Error("IFCを読み込めませんでした");
      try {
        const data = await readElements(api, m, IFC);
        if (dead) return;
        const scene = new T.Scene(),
          group = new T.Group();
        scene.add(group);
        const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        el.replaceChildren(renderer.domElement);
        const cam = new T.OrthographicCamera(-10, 10, 10, -10, 0.01, 10000);
        const controls = new OrbitControls(cam, renderer.domElement);
        controls.enablePan = true;
        const render = () => renderer.render(scene, cam);
        controls.addEventListener("change", render);
        scene.add(new T.AmbientLight(0xffffff, 2));
        const sun = new T.DirectionalLight(0xffffff, 2.4);
        sun.position.set(4, 9, 5);
        scene.add(sun);
        const ids = new Set(
          data.filter((e) => e.type === "room").map((e) => e.id),
        );
        function mesh(flat: IFC.FlatMesh) {
          const id = flat.expressID,
            isRoom = ids.has(id);
          for (let j = 0; j < flat.geometries.size(); j++) {
            const placed = flat.geometries.get(j);
            if (placed.geomType !== 0) continue;
            const g = api.GetGeometry(m, placed.geometryExpressID);
            const geom = new T.BufferGeometry();
            const vert = api
              .GetVertexArray(g.GetVertexData(), g.GetVertexDataSize())
              .slice();
            const buffer = new T.InterleavedBuffer(vert, 6);
            geom.setAttribute(
              "position",
              new T.InterleavedBufferAttribute(buffer, 3, 0),
            );
            geom.setAttribute(
              "normal",
              new T.InterleavedBufferAttribute(buffer, 3, 3),
            );
            geom.setIndex(
              new T.BufferAttribute(
                api
                  .GetIndexArray(g.GetIndexData(), g.GetIndexDataSize())
                  .slice(),
                1,
              ),
            );
            g.delete();
            const mat = new T.MeshStandardMaterial({
              color: isRoom ? 0x336dd8 : 0xcad4dd,
              side: T.DoubleSide,
              roughness: 1,
              transparent: isRoom,
              opacity: isRoom ? 0.24 : 1,
              depthWrite: !isRoom,
            });
            const obj = new T.Mesh(geom, mat);
            obj.applyMatrix4(
              new T.Matrix4().fromArray(placed.flatTransformation),
            );
            obj.userData = { id, isRoom };
            obj.visible = !isRoom;
            if (!isRoom) {
              const edges = new T.LineSegments(
                new T.EdgesGeometry(geom, 25),
                new T.LineBasicMaterial({
                  color: 0x6e8094,
                  transparent: true,
                  opacity: 0.52,
                }),
              );
              obj.add(edges);
            }
            group.add(obj);
          }
        }
        api.StreamAllMeshes(m, (flat) => {
          if (!ids.has(flat.expressID)) mesh(flat);
        });
        api.StreamAllMeshesWithTypes(m, [IFC.IFCSPACE], mesh);
        const bounds = new T.Box3().setFromObject(group),
          center = bounds.getCenter(new T.Vector3()),
          size = bounds.getSize(new T.Vector3()).length() || 8;
        const grid = new T.GridHelper(size * 3, 48, 0xaebfd0, 0xd0dae3);
        grid.position.copy(center);
        grid.position.y = bounds.min.y - 0.03;
        scene.add(grid);
        const resize = () => {
          const w = el.clientWidth,
            h = el.clientHeight || 230;
          renderer.setSize(w, h);
          const half = size * 0.43;
          cam.left = (-half * w) / h;
          cam.right = (half * w) / h;
          cam.top = half;
          cam.bottom = -half;
          cam.updateProjectionMatrix();
          render();
        };
        reset.current = () => {
          cam.position
            .copy(center)
            .add(new T.Vector3(0.85, 0.95, 1.2).multiplyScalar(size));
          cam.zoom = 1;
          cam.far = size * 15;
          controls.target.copy(center);
          controls.update();
          resize();
        };
        reset.current();
        const ro = new ResizeObserver(resize);
        ro.observe(el);
        highlight.current = (v) => {
          for (const item of group.children) {
            const obj = item as T.Mesh<
              T.BufferGeometry,
              T.MeshStandardMaterial
            >;
            if (obj.userData.isRoom) obj.visible = obj.userData.id === v;
            else
              obj.material.color.setHex(
                obj.userData.id === v ? 0x3276d9 : 0xcad4dd,
              );
          }
          el.dataset.selected = String(v ?? "");
          render();
        };
        highlight.current(selection.current);
        const ray = new T.Raycaster();
        let down = [0, 0];
        const start = (e: PointerEvent) => {
          down = [e.clientX, e.clientY];
        };
        const end = (e: PointerEvent) => {
          if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
          const b = el.getBoundingClientRect();
          ray.setFromCamera(
            new T.Vector2(
              ((e.clientX - b.left) / b.width) * 2 - 1,
              1 - ((e.clientY - b.top) / b.height) * 2,
            ),
            cam,
          );
          const hit = ray.intersectObjects(
            group.children.filter((o) => o.userData.isRoom),
            false,
          )[0];
          if (hit) pick.current(hit.object.userData.id);
        };
        el.addEventListener("pointerdown", start);
        el.addEventListener("pointerup", end);
        dispose = () => {
          el.removeEventListener("pointerdown", start);
          el.removeEventListener("pointerup", end);
          ro.disconnect();
          controls.dispose();
          scene.traverse((o) => {
            if (o instanceof T.Mesh || o instanceof T.LineSegments) {
              o.geometry.dispose();
              for (const m of ([] as T.Material[]).concat(o.material))
                m.dispose();
            }
          });
          renderer.dispose();
          renderer.domElement.remove();
          highlight.current = () => {};
        };
        onData(data);
        setState(data.length ? "ready" : "empty");
      } finally {
        api.CloseModel(m);
      }
    })().catch((e) => {
      if (!dead) setState(e.message);
    });
    return () => {
      dead = true;
      dispose();
    };
  }, [file, onData]);
  useEffect(() => {
    highlight.current(selected);
  }, [selected]);
  return (
    <div className="model-view">
      <div className="canvas-host" ref={host} />
      <span className="viewer-tag">
        <Box size={12} /> IFC MODEL <i /> 3D
      </span>
      <button
        className="viewer-reset"
        title={en ? "Reset camera" : "視点をリセット"}
        onClick={() => reset.current()}
      >
        <RotateCcw size={15} />
      </button>
      <span className="view-caption">
        {en
          ? "Drag to orbit · Scroll to zoom"
          : "ドラッグで回転 · スクロールで拡大"}
      </span>
      {state !== "ready" && (
        <div className="viewer-message">
          {state === "loading" ? (
            <>
              <LoaderCircle className="spin" size={18} /> IFC 読み込み中…
            </>
          ) : state === "empty" ? (
            "確認対象の居室・階段がありません"
          ) : (
            state
          )}
        </div>
      )}
    </div>
  );
}
