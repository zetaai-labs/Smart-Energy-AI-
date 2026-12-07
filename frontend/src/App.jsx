
import { useEffect, useState } from "react";

function App() {
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("http://127.0.0.1:8000/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend request failed");
        }
        return response.json();
      })
      .then((data) => {
        setBackendStatus(data.status);
      })
      .catch((err) => {
        setBackendStatus("Disconnected");
        setError(err.message);
      });
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center">
      <h1 className="text-4xl font-bold text-cyan-400">
        PetroSense AI
      </h1>

      <p className="mt-3 text-slate-300">
        Industrial Monitoring & Energy Intelligence
      </p>

      <div className="mt-8 rounded-xl bg-slate-800 p-6 text-center">
        <h2 className="text-xl font-semibold">Backend Connection</h2>

        <p className="mt-3 text-lg">
          Status:{" "}
          <span className="text-green-400">{backendStatus}</span>
        </p>

        {error && <p className="mt-2 text-red-400">{error}</p>}
      </div>
    </div>
  );
}

export default App;
