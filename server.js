
// ==========================================
// CATUR JAWA MULTIPLAYER - SERVER
// ==========================================

// 1. Import library
const express = require("express");
const http = require("http");
const path = require("path");
const crypto = require("crypto");
const { Server } = require("socket.io");

// 2. Inisialisasi server
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    maxHttpBufferSize: 10000
});

// 3. Menyediakan file frontend
app.use(express.static(
    path.join(__dirname, "public")
));

// 4. Penyimpanan room di RAM
const rooms = new Map();

// 5. Kombinasi kemenangan
const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
];

// 6. Jalur pergerakan yang sah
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

// 7. Membuat kode room unik
function generateRoomCode() {
    let code;

    do {
        code = crypto.randomBytes(3)
            .toString("hex")
            .toUpperCase();
    } while (rooms.has(code));

    return code;
}

// 8. Membuat kondisi awal permainan
function newGame() {
    return {
        board: Array(9).fill(null),
        turn: "X",
        placed: { X: 0, O: 0 },
        winner: null,
        winningLine: [],
        reason: "",
        moveCount: 0
    };
}

// 9. Membuat objek room
function createRoom(code, socketId) {
    return {
        code: code,
        players: {
            X: socketId,
            O: null
        },
        scores: { X: 0, O: 0 },
        rematch: [],
        ...newGame()
    };
}

// 10. Mengambil room pemain
function getRoom(socket) {
    return rooms.get(socket.data.roomCode);
}

// 11. Mengambil simbol pemain
function getRole(room, socket) {
    if (!room) return null;

    if (room.players.X === socket.id) {
        return "X";
    }

    if (room.players.O === socket.id) {
        return "O";
    }

    return null;
}

// 12. Mengirim pesan kesalahan
function sendError(socket, message) {
    socket.emit("gameError", message);
}

// 13. Mengirim kondisi game ke semua pemain
function broadcastState(room) {
    io.to(room.code).emit("gameState", {
        code: room.code,
        board: room.board,
        turn: room.turn,
        placed: room.placed,
        winner: room.winner,
        winningLine: room.winningLine,
        reason: room.reason,
        scores: room.scores,
        rematch: room.rematch,
        playerCount:
            Object.values(room.players)
                .filter(Boolean).length,
        moveCount: room.moveCount
    });
}

// 14. Memeriksa kombinasi kemenangan
function checkWinner(board, role) {
    return WIN_LINES.find(line =>
        line.every(index => board[index] === role)
    ) || null;
}

// 15. Validasi indeks papan
function validIndex(index) {
    return Number.isInteger(index)
        && index >= 0
        && index < 9;
}

// 16. Memeriksa langkah yang tersedia
function hasLegalMove(board, role) {
    return board.some((piece, index) =>
        piece === role &&
        ADJACENT[index].some(
            target => board[target] === null
        )
    );
}

// 17. Menentukan hasil permainan
function finishGame(room, winner, reason, line = []) {
    room.winner = winner;
    room.reason = reason;
    room.winningLine = line;

    if (winner === "X" || winner === "O") {
        room.scores[winner]++;
    }
}

// 18. Mengeluarkan pemain dari room
function leaveRoom(socket) {
    const room = getRoom(socket);

    if (!room) {
        socket.data.roomCode = null;
        return;
    }

    // Pertandingan dibubarkan jika pemain keluar
    socket.to(room.code).emit(
        "roomClosed",
        "Lawan meninggalkan permainan."
    );

    // Menghapus keanggotaan seluruh pemain
    for (const id of Object.values(room.players)) {
        if (!id) continue;

        const member = io.sockets.sockets.get(id);

        if (member) {
            member.data.roomCode = null;
            member.leave(room.code);
        }
    }

    socket.data.roomCode = null;
    socket.leave(room.code);
    rooms.delete(room.code);
}

// ==========================================
// 19. EVENT KONEKSI SOCKET.IO
// ==========================================

io.on("connection", (socket) => {

    console.log("Pemain terhubung:", socket.id);

    // ======================================
    // EVENT: MEMBUAT ROOM
    // ======================================

    socket.on("createRoom", () => {

        if (getRoom(socket)) {
            return sendError(
                socket, "Keluar dari room sebelumnya."
            );
        }

        const code = generateRoomCode();
        const room = createRoom(code, socket.id);

        rooms.set(code, room);

        socket.data.roomCode = code;
        socket.join(code);

        socket.emit("roomJoined", {
            code: code,
            role: "X"
        });

        broadcastState(room);

        console.log("Room dibuat:", code);
    });

    // ======================================
    // EVENT: BERGABUNG KE ROOM
    // ======================================

    socket.on("joinRoom", (input) => {

        if (getRoom(socket)) {
            return sendError(
                socket, "Anda sudah berada dalam room."
            );
        }

        if (typeof input !== "string") {
            return sendError(socket, "Kode tidak valid.");
        }

        const code = input.trim().toUpperCase();
        const room = rooms.get(code);

        if (!room) {
            return sendError(
                socket, "Room tidak ditemukan."
            );
        }

        if (room.players.O !== null) {
            return sendError(
                socket, "Room sudah penuh."
            );
        }

        room.players.O = socket.id;

        socket.data.roomCode = code;
        socket.join(code);

        socket.emit("roomJoined", {
            code: code,
            role: "O"
        });

        broadcastState(room);

        console.log("Pemain bergabung:", code);
    });

    // ======================================
    // EVENT: MELETAKKAN / MENGGESER BIDAK
    // ======================================

    socket.on("makeMove", (data) => {

        const room = getRoom(socket);
        const role = getRole(room, socket);

        if (!room || !role) {
            return sendError(socket, "Room tidak valid.");
        }

        if (!room.players.X || !room.players.O) {
            return sendError(socket, "Tunggu lawan.");
        }

        if (room.winner !== null) {
            return sendError(socket, "Game telah selesai.");
        }

        if (room.turn !== role) {
            return sendError(socket, "Bukan giliran Anda.");
        }

        if (!data || typeof data !== "object") {
            return sendError(socket, "Data tidak valid.");
        }

        const { from, to } = data;

        if (!validIndex(to)) {
            return sendError(socket, "Posisi tidak valid.");
        }

        if (room.board[to] !== null) {
            return sendError(socket, "Titik sudah terisi.");
        }

        const placementPhase =
            room.placed.X + room.placed.O < 6;

        // FASE 1: Meletakkan bidak
        if (placementPhase) {

            if (from !== null || room.placed[role] >= 3) {
                return sendError(
                    socket, "Peletakan bidak tidak sah."
                );
            }

            room.board[to] = role;
            room.placed[role]++;

        } else {

            // FASE 2: Menggeser bidak
            if (!validIndex(from)) {
                return sendError(
                    socket, "Pilih bidak terlebih dahulu."
                );
            }

            if (room.board[from] !== role) {
                return sendError(
                    socket, "Bidak bukan milik Anda."
                );
            }

            if (!ADJACENT[from].includes(to)) {
                return sendError(
                    socket, "Bidak harus mengikuti garis."
                );
            }

            room.board[from] = null;
            room.board[to] = role;
        }

        room.moveCount++;

        // Memeriksa kemenangan
        const line = checkWinner(room.board, role);

        if (line) {

            finishGame(
                room, role,
                "Berhasil menyusun tiga bidak.",
                line
            );

        } else {

            // Mengganti giliran
            room.turn = role === "X" ? "O" : "X";

            const allPlaced =
                room.placed.X + room.placed.O === 6;

            // Aturan tambahan: kalah jika tidak bisa bergerak
            if (
                allPlaced &&
                !hasLegalMove(room.board, room.turn)
            ) {
                finishGame(
                    room, role,
                    "Lawan tidak memiliki langkah sah."
                );

            // Batas langkah untuk mencegah game tanpa akhir
            } else if (room.moveCount >= 100) {

                finishGame(
                    room, "draw",
                    "Batas 100 langkah tercapai."
                );
            }
        }

        // Sinkronisasi ke kedua pemain
        broadcastState(room);
    });

    // ======================================
    // EVENT: PERTANDINGAN ULANG
    // ======================================

    socket.on("requestRematch", () => {

        const room = getRoom(socket);
        const role = getRole(room, socket);

        if (!room || !role || room.winner === null) {
            return;
        }

        if (!room.rematch.includes(role)) {
            room.rematch.push(role);
        }

        // Kedua pemain harus menyetujui
        if (room.rematch.length === 2) {
            Object.assign(room, newGame());
            room.rematch = [];
        }

        broadcastState(room);
    });

    // ======================================
    // EVENT: KELUAR DARI ROOM
    // ======================================

    socket.on("leaveRoom", () => {

        leaveRoom(socket);

        socket.emit(
            "roomClosed",
            "Anda telah keluar dari room."
        );
    });

    // ======================================
    // EVENT: KONEKSI TERPUTUS
    // ======================================

    socket.on("disconnect", () => {

        console.log("Pemain terputus:", socket.id);

        leaveRoom(socket);
    });
});

// 20. Menjalankan server
const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
    console.log(
        `Server berjalan di http://localhost:${PORT}`
    );
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Catur Jawa berjalan di port ${PORT}`);
});
