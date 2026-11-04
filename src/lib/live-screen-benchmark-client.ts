/** Enable on Operator/Judge/Venue tabs: sessionStorage.setItem("aiArenaLiveBenchmark", "1") */
export function recordLiveScreenBenchmarkMarker(
  marker: string,
  meta?: Record<string, string | number | boolean | null>,
) {
  if (typeof window === "undefined") return;
  if (window.sessionStorage?.getItem("aiArenaLiveBenchmark") !== "1") return;
  console.info("[live-screen-benchmark]", { marker, t: performance.now(), ...meta });
}
