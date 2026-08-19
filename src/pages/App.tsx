import { useEffect } from "react";
import { useStore } from "../store";
import { ProductShell } from "../components/product/ProductShell";

export default function App() {
  const init = useStore((s) => s.init);
  useEffect(() => {
    init();
  }, [init]);
  return <ProductShell />;
}
