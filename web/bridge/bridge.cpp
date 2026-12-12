// ---------------------------------------------------------------------------
// WebAssembly bridge for NFA's Gambit.
//
// This file contains NO chess logic. It is the "communication layer" from
// PROJECT.md Phase 5: it exposes the engine's public Board API to JavaScript
// through a flat C interface so the website can run the real C++ engine.
//
// Move encoding (one int):  start | end << 6 | flag << 12 | promotion << 15
// Piece encoding  (one int): -1 empty, else color * 8 + type
// ---------------------------------------------------------------------------

#include <climits>
#include <memory>
#include <emscripten/emscripten.h>

#include "Board.hpp"

static std::unique_ptr<Board> g_board;
static int g_moves[256];

static int encodeMove(const Move& m) {
    return m.start_square
         | (m.end_square << 6)
         | (static_cast<int>(m.moveType) << 12)
         | (static_cast<int>(m.promotion) << 15);
}

static Move decodeMove(int code) {
    Move m;
    m.start_square = code & 63;
    m.end_square   = (code >> 6) & 63;
    m.moveType     = static_cast<MoveFlag>((code >> 12) & 7);
    m.promotion    = static_cast<PieceType>((code >> 15) & 7);
    return m;
}

static int copyMoves(const std::vector<Move>& moves) {
    int n = 0;
    for (const Move& m : moves) {
        if (n >= 256) break;
        g_moves[n++] = encodeMove(m);
    }
    return n;
}

static Board& board() {
    if (!g_board) {
        g_board = std::make_unique<Board>();
        g_board->setupStartingPosition();
    }
    return *g_board;
}

extern "C" {

EMSCRIPTEN_KEEPALIVE void ng_new_game() {
    g_board = std::make_unique<Board>();
    g_board->setupStartingPosition();
}

// An empty board (white to move) for custom demo positions.
EMSCRIPTEN_KEEPALIVE void ng_clear() {
    g_board = std::make_unique<Board>();
}

EMSCRIPTEN_KEEPALIVE void ng_place(int type, int color, int square) {
    board().placePiece(static_cast<PieceType>(type),
                       static_cast<PieceColor>(color),
                       static_cast<Square>(square));
}

EMSCRIPTEN_KEEPALIVE int ng_piece_at(int square) {
    const Piece* p = board().getPieceAt(square);
    if (!p) return -1;
    return static_cast<int>(p->getColor()) * 8 + static_cast<int>(p->getType());
}

EMSCRIPTEN_KEEPALIVE int ng_active_color() {
    return static_cast<int>(board().getActiveColor());
}

EMSCRIPTEN_KEEPALIVE int* ng_move_buffer() { return g_moves; }

EMSCRIPTEN_KEEPALIVE int ng_legal_for_square(int square) {
    return copyMoves(board().getLegalMovesForSquare(square));
}

// The piece's own move generator, before the legality filter (for the site's demo).
EMSCRIPTEN_KEEPALIVE int ng_pseudo_for_square(int square) {
    const Piece* p = board().getPieceAt(square);
    if (!p) return 0;
    return copyMoves(p->getMoves(board(), square));
}

EMSCRIPTEN_KEEPALIVE int ng_legal_all() {
    return copyMoves(board().getLegalMoves(board().getActiveColor()));
}

EMSCRIPTEN_KEEPALIVE int ng_play(int code) {
    return board().playMove(decodeMove(code)) ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE void ng_undo() { board().undoLastMove(); }

EMSCRIPTEN_KEEPALIVE int ng_in_check() {
    return board().isInCheck(board().getActiveColor()) ? 1 : 0;
}

// 0 playing, 1 check, 2 checkmate, 3 stalemate
EMSCRIPTEN_KEEPALIVE int ng_status() {
    Board& b = board();
    PieceColor c = b.getActiveColor();
    if (b.isCheckMate(c)) return 2;
    if (b.isStalemate(c)) return 3;
    return b.isInCheck(c) ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE int ng_eval() { return board().eval(); }

// Engine's search. Returns -1 when there is nothing to play.
EMSCRIPTEN_KEEPALIVE int ng_best_move(int depth) {
    Board& b = board();
    if (b.getLegalMoves(b.getActiveColor()).empty()) return -1;
    return encodeMove(b.getBestMove(depth));
}

}
