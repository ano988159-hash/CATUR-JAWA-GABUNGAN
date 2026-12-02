
// ==========================================
// CATUR JAWA MULTIPLAYER - CLIENT
// ==========================================

// 1. Koneksi ke server Socket.IO
const socket = io();

// 2. Mengambil elemen HTML
const $ = id => document.getElementById(id);

const lobby = $("lobby");
const game = $("game");
const nodes = document.querySelectorAll(".node");

// 3. Variabel lokal client
let myRole = null;
let roomCode = null;
let state = null;
let selected = null;
let pending = false;

// Jalur untuk membantu tampilan pilihan gerakan
const ADJACENT = [
    [1, 3, 4],
    [0, 2, 4],
    [1, 4, 5],
    [0, 4, 6],
    [0, 1, 2, 3, 5, 6, 7, 8],
    [2, 4, 8],
    [3, 4, 7],
    [4, 6, 8],
    [4, 5, 7]
];

// 4. Menampilkan pesan
function showMessage(message) {
    $("message").textContent = message;
}

// 5. Kembali ke lobby
function showLobby(message = "") {

    myRole = null;
    roomCode = null;
    state = null;
    selected = null;
    pending = false;

    game.hidden = true;
    lobby.hidden = false;

    $("createBtn").disabled = !socket.connected;
    $("joinBtn").disabled = !socket.connected;

    showMessage(message);
}

// 6. Status koneksi berhasil
socket.on("connect", () => {

    $("connectionStatus").textContent =
        "● Terhubung ke server";

    showLobby();

    console.log("Socket ID:", socket.id);
});

// 7. Status koneksi terputus
socket.on("disconnect", () => {

    $("connectionStatus").textContent =
        "○ Koneksi terputus";

    showLobby("Koneksi terputus. Silakan masuk kembali.");
});

// 8. Kesalahan koneksi
socket.on("connect_error", () => {

    $("connectionStatus").textContent =
        "○ Menghubungkan ulang...";

    showMessage("Server belum dapat dihubungi.");
});

// 9. Membuat room
$("createBtn").addEventListener("click", () => {

    if (!socket.connected) return;

    showMessage("");

    socket.emit("createRoom");
});

// 10. Bergabung ke room
$("joinBtn").addEventListener("click", () => {

    if (!socket.connected) return;

    const code = $("roomInput").value
        .trim().toUpperCase();

    if (!/^[A-F0-9]{6}$/.test(code)) {
        return showMessage(
            "Masukkan enam karakter kode room yang benar."
        );
    }

    showMessage("");

    socket.emit("joinRoom", code);
});

// Menekan Enter untuk bergabung
$("roomInput").addEventListener("keydown", event => {
    if (event.key === "Enter") {
        $("joinBtn").click();
    }
});

// 11. Server mengonfirmasi masuk room
socket.on("roomJoined", data => {

    roomCode = data.code;
    myRole = data.role;
    selected = null;
    pending = false;
    state = null;

    lobby.hidden = true;
    game.hidden = false;

    $("roomCode").textContent = roomCode;

    $("myRole").textContent =
        myRole === "X"
            ? "Anda: Pemain 1 (Bidak Emas)"
            : "Anda: Pemain 2 (Bidak Biru)";

    showMessage("");
});

// 12. Menerima kondisi game terbaru
socket.on("gameState", data => {

    if (data.code !== roomCode) return;

    state = data;
    selected = null;
    pending = false;

    showMessage("");

    renderGame();
});

// 13. Menerima pesan kesalahan
socket.on("gameError", message => {

    pending = false;

    renderGame();

    showMessage(message);
});

// 14. Menangani room yang ditutup
socket.on("roomClosed", message => {

    showLobby(message);
});

// 15. Memeriksa apakah pemain boleh bergerak
function canPlay() {

    return socket.connected
        && state !== null
        && state.playerCount === 2
        && state.winner === null
        && state.turn === myRole
        && !pending;
}

// 16. Memeriksa fase permainan
function isPlacementPhase() {

    return state.placed.X + state.placed.O < 6;
}

// 17. Memperbarui tampilan game
function renderGame() {

    if (!state) return;

    $("scoreX").textContent = state.scores.X;
    $("scoreO").textContent = state.scores.O;

    const placement = isPlacementPhase();

    // Memperbarui setiap titik
    nodes.forEach((node, index) => {

        const piece = state.board[index];

        node.className = "node";

        if (piece === "X") {
            node.classList.add("x");
        }

        if (piece === "O") {
            node.classList.add("o");
        }

        if (selected === index) {
            node.classList.add("selected");
        }

        if (state.winningLine.includes(index)) {
            node.classList.add("winning");
        }

        const available =
            canPlay()
            && piece === null
            && (
                placement ||
                (
                    selected !== null &&
                    ADJACENT[selected].includes(index)
                )
            );

        if (available) {
            node.classList.add("available");
        }

        const selectable =
            canPlay() &&
            !placement &&
            piece === myRole;

        node.disabled = !(available || selectable);

        const label =
            piece === "X" ? "bidak emas" :
            piece === "O" ? "bidak biru" :
            "kosong";

        node.setAttribute(
            "aria-label",
            `Titik ${index + 1}, ${label}`
        );
    });

    // Memperbarui informasi giliran
    if (state.playerCount < 2) {

        $("gameStatus").textContent =
            "Menunggu teman bergabung...";

        $("phaseText").textContent =
            "Bagikan kode room kepada teman Anda.";

    } else if (state.winner === "draw") {

        $("gameStatus").textContent = "Permainan Seri!";
        $("phaseText").textContent = state.reason;

    } else if (state.winner !== null) {

        $("gameStatus").textContent =
            state.winner === myRole
                ? "Anda Menang!"
                : "Anda Kalah!";

        $("phaseText").textContent = state.reason;

    } else {

        $("gameStatus").textContent =
            state.turn === myRole
                ? "Giliran Anda"
                : "Giliran Lawan";

        $("phaseText").textContent =
            placement
                ? `Fase Peletakan — Sisa bidak: ${
                    3 - state.placed[myRole]
                }`
                : "Fase Pergerakan — Pilih dan geser bidak";
    }

    // Tombol pertandingan ulang
    const finished = state.winner !== null;

    $("rematchBtn").hidden = !finished;

    $("rematchBtn").disabled =
        state.rematch.includes(myRole);

    $("rematchBtn").textContent =
        state.rematch.includes(myRole)
            ? "Menunggu persetujuan lawan..."
            : "Main Lagi";
}

// 18. Mengirim permintaan langkah
function sendMove(from, to) {

    if (!canPlay()) return;

    pending = true;

    renderGame();

    socket.emit("makeMove", {
        from: from,
        to: to
    });
}

// 19. Menangani klik pada papan
nodes.forEach((node, index) => {

    node.addEventListener("click", () => {

        if (!canPlay()) return;

        const piece = state.board[index];

        // Fase meletakkan bidak
        if (isPlacementPhase()) {

            if (piece === null) {
                sendMove(null, index);
            }

            return;
        }

        // Fase memilih bidak sendiri
        if (piece === myRole) {

            selected =
                selected === index ? null : index;

            renderGame();

            return;
        }

        // Fase menggeser bidak
        if (
            selected !== null &&
            piece === null &&
            ADJACENT[selected].includes(index)
        ) {
            sendMove(selected, index);
        }
    });
});

// 20. Meminta pertandingan ulang
$("rematchBtn").addEventListener("click", () => {

    if (socket.connected) {
        socket.emit("requestRematch");
    }
});

// 21. Keluar dari room
$("leaveBtn").addEventListener("click", () => {

    if (confirm("Keluar dari pertandingan?")) {
        socket.emit("leaveRoom");
    }
});

// 22. Menyalin kode room
$("copyBtn").addEventListener("click", async () => {

    try {

        await navigator.clipboard.writeText(roomCode);

        showMessage("Kode room berhasil disalin.");

    } catch {

        window.prompt("Salin kode room:", roomCode);
    }
});
