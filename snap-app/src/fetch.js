let worker = null;
let nextRequestId = 1;
const pending = new Map();

function getBaseUrl() {
    const publicUrl = process.env.PUBLIC_URL || '';
    if (publicUrl.startsWith('http://') || publicUrl.startsWith('https://')) {
        return publicUrl;
    }
    return window.location.origin + publicUrl;
}

function getWorker() {
    if (!worker) {
        worker = new Worker(new URL('./engine/solver.worker.js', import.meta.url));
        worker.onmessage = (event) => {
            const { id, ok, data, error } = event.data;
            const entry = pending.get(id);
            if (!entry) return;
            pending.delete(id);
            if (ok) {
                entry.resolve(data);
            } else {
                entry.reject(new Error(error || 'Solver error'));
            }
        };
        worker.onerror = (event) => {
            const err = new Error(event.message || 'Solver worker crashed');
            for (const entry of pending.values()) {
                entry.reject(err);
            }
            pending.clear();
            worker = null;
        };
        // Preload dictionaries in background as soon as the app starts
        worker.postMessage({ id: 0, type: 'warmup', baseUrl: getBaseUrl() });
    }
    return worker;
}

// Start loading dictionary in background immediately
if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    getWorker();
}

export function postJson(args, onSuccess, onError) {
    const w = getWorker();
    const id = nextRequestId++;
    new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        w.postMessage({
            id,
            type: 'request',
            baseUrl: getBaseUrl(),
            path: args.path,
            body: args.body,
        });
    }).then(
        data => {
            if (onSuccess) onSuccess(data);
        },
        err => {
            alert(err.message);
            if (onError) onError(err);
        }
    );
}
