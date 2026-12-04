#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <iostream>
#include <queue>
#include <string>
#include <vector>
#include <fstream>
#include <sstream>
#include <csignal>
#include <cctype>
#include <filesystem>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#ifdef _MSC_VER
#pragma comment(lib, "ws2_32.lib")
#endif
typedef SOCKET sock_t;
static const sock_t BAD_SOCK = INVALID_SOCKET;
#define CLOSE_SOCK closesocket
#else
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
typedef int sock_t;
static const sock_t BAD_SOCK = -1;
#define CLOSE_SOCK close
#endif

// ---------- difficulty ----------
// The game starts on Normal. Easy / Normal / Hard can be picked in the game (Difficulty button).
// To change what a difficulty means, edit the numbers in applyDifficulty() below.
const int   LIGHT_RADIUS   = 5;   // how far a lamp lights the floor
const int   SHADOW_LENGTH  = 3;   // how far away your shadow is cast
const int   NOISE_RANGE    = 8;   // how far a swap or lamp noise travels
const int   SMOKE_RADIUS   = 2;
const int   UNDO_STEPS     = 300; // how many turns U can rewind
static int  VIEW_RANGE, DARK_SIGHT, SWAP_COOLDOWN, SEARCH_TURNS, CAM_RANGE, CAM_TURNS, LEAP_COOLDOWN,
            HOUND_SENSE, DECOY_TURNS, SMOKE_TURNS, HINTS_PER_LEVEL, START_PEBBLES, EXTRA_SMOKE, EXTRA_DECOY;
static int  DIFFICULTY = 1;       // 0 easy, 1 normal, 2 hard
static const char* DIFFICULTY_NAMES[] = {"Easy", "Normal", "Hard"};

static void applyDifficulty(int d) {
    if (d < 0 || d > 2) d = 1;
    DIFFICULTY = d;
    //                     easy normal hard
    const int view[]     = {4,   5,    7};   // how far guards can see you in light
    const int dark[]     = {1,   1,    2};   // guards notice you in the dark within this distance
    const int swapCd[]   = {1,   2,    3};   // turns before you can swap again
    const int search[]   = {5,   4,    3};   // how long a guard looks around at a noise
    const int camRange[] = {4,   5,    6};   // how far a security camera sees
    const int camTurns[] = {5,   4,    3};   // a camera turns a quarter every this many turns
    const int leapCd[]   = {1,   2,    3};   // turns before you can leap again
    const int hound[]    = {3,   4,    5};   // hounds smell you this far away, light or dark
    const int decoy[]    = {10,  8,    6};   // how long a decoy keeps guards busy
    const int smokeT[]   = {9,   7,    5};   // how long a smoke cloud hides you
    const int hints[]    = {9,   5,    3};   // how many times per level Umbra points the way
    const int pebbles[]  = {8,   5,    3};   // pebbles you start each level with
    const int xSmoke[]   = {1,   0,    0};   // extra smoke bombs on top of the level file
    const int xDecoy[]   = {1,   0,    0};   // extra decoys on top of the level file
    VIEW_RANGE = view[d]; DARK_SIGHT = dark[d]; SWAP_COOLDOWN = swapCd[d]; SEARCH_TURNS = search[d];
    CAM_RANGE = camRange[d]; CAM_TURNS = camTurns[d]; LEAP_COOLDOWN = leapCd[d]; HOUND_SENSE = hound[d];
    DECOY_TURNS = decoy[d]; SMOKE_TURNS = smokeT[d]; HINTS_PER_LEVEL = hints[d]; START_PEBBLES = pebbles[d];
    EXTRA_SMOKE = xSmoke[d]; EXTRA_DECOY = xDecoy[d];
}
static const bool DIFFICULTY_READY = (applyDifficulty(1), true);
// ----------------------------------------------------------

struct Pos {
    int x = 0;
    int y = 0;
    bool operator==(const Pos& o) const { return x == o.x && y == o.y; }
    bool operator!=(const Pos& o) const { return !(*this == o); }
};

enum class State { Patrol, Investigate, Chase, Return };

struct Guard {
    Pos   pos;
    Pos   home;
    int   fx = 1;      // facing direction
    int   fy = 0;
    State state = State::Patrol;
    Pos   target;
    int   wait = 0;    // turns left to search at a noise
    bool  hound = false;   // fast, smells you in the dark, sees all around
};

struct Cam {
    Pos pos;
    int phase = 0;   // which direction it starts facing
};

static std::vector<std::vector<std::string>> LEVELS = {
    {
        "########################################",
        "#@.....#...........#.........#.........#",
        "#..*...=.....*.....=.........#....*....#",
        "#......#...........#.....*...=.........#",
        "#......#...........#..V......#.........#",
        "#......#...........#.........#....G....#",
        "#......#...........#......$..#.........#",
        "#......#.....G.....#.........#.........#",
        "#....................................E.#",
        "########################################",
    },
    {
        "########################################",
        "#....................................E.#",
        "#......#...........#.....*...=.........#",
        "#......#....G......#.........#......V..#",
        "#......#...........#.........#.....*...#",
        "#..*...=...........#...V.....#.........#",
        "#......#......*....=.........#....G....#",
        "#......#...........#.........#.........#",
        "#@.....#...........#......$..#.........#",
        "########################################",
    },
    {
        "########################################",
        "#@.....#...........#.........#.........#",
        "#..*...=.....*.....=.....*...=......V..#",
        "#......#...........#..V......#.........#",
        "#......#..G........#.........#...G.....#",
        "#......#...........#.........#.........#",
        "#......=...*.......=...*.....=.....*...#",
        "#......#........V..#.....G...#.$.......#",
        "#.E....................................#",
        "########################################",
    },
    {
        "########################################",
        "#............#.............#...........#",
        "#.@......*...=......*......#...........#",
        "#............#.............#.....*..$..#",
        "#............#....G........#...........#",
        "#............#.......*.....#...........#",
        "#....*.....................D...G.......#",
        "#............#..........K..#........*..#",
        "#.E..........#.............#...........#",
        "########################################",
    },
    {
        "########################################",
        "#@.......#..........#..........#......E#",
        "#...*....#.T...*....=..........#.......#",
        "#........#..........#....G..*..D..*....#",
        "#...............#...#...#......#...T...#",
        "#........#...#..#...#...#......#.......#",
        "#........#...#.............#...#....$..#",
        "#....*...=....*...T.#......#...#.T..*..#",
        "#........#..........#.K..*.....#.......#",
        "########################################",
    },
    {
        "########################################",
        "#@.....#.........#.........#...........#",
        "#......#....*..T.=..*......#....*#...$.#",
        "#..*...=...#.....#....V....#.....#.....#",
        "#......#...#.....#.........#...........#",
        "#......#.............#.....#.....G.....#",
        "#......#....G....#...#..*..D.......*...#",
        "#...*..#.......*.#.........#..T.....T..#",
        "#E...............#.......K.#...........#",
        "########################################",
    },
};

static std::vector<std::string> LEVEL_NAMES = {"The Mansion", "The Gallery", "The Vault Run", "The Locked Wing", "Sentry Hall", "Midnight Manor"};
static std::vector<int> LEVEL_PAR = {80, 95, 115, 140, 95, 170};   // turns for the 3rd star
static std::vector<int> LEVEL_SMOKE;   // smoke bombs you start each level with
static std::vector<int> LEVEL_DECOY;   // decoys you start each level with
static std::vector<std::string> LEVEL_THEME;   // look of each level (picked in the front end)

static std::string jsonEscape(const std::string& s) {
    std::string r;
    for (char c : s) {
        if (c == '"' || c == '\\') r += '\\';
        r += c;
    }
    return r;
}

class Game {
public:
    Game() {
        bestStars.assign(LEVELS.size(), 0);
        pagesGot.assign(LEVELS.size(), false);
        hasPage.assign(LEVELS.size(), false);
        LEVEL_SMOKE.resize(LEVELS.size(), 0);
        LEVEL_DECOY.resize(LEVELS.size(), 0);
        LEVEL_THEME.resize(LEVELS.size(), "");
        for (size_t i = 0; i < LEVELS.size(); i++)
            for (const auto& row : LEVELS[i])
                if (row.find('L') != std::string::npos) hasPage[i] = true;
        reset();
    }

    void reset() {
        grid.clear();
        guards.clear();
        hasTreasure = false;
        gameOver = false;
        turn = 0;
        swapCooldown = 0;
        swaps = 0;
        pebbles = START_PEBBLES;
        lastDx = 0;
        lastDy = 1;
        outcome = 0;
        ev.clear();
        pageNew = false;
        hints = HINTS_PER_LEVEL;
        hintSeq = 0;
        hintKind = 0;
        leapCd = 0;
        decoyLeft = 0;
        hasKey = false;
        spotted = false;
        alarms = 0;
        stars = 0;
        finalTurns = 0;
        cams.clear();
        loadLevel();
        refresh();
    }

    void nextLevel() {
        if (level + 1 < (int)LEVELS.size()) level++;
        reset();
    }

    void gotoLevel(int n) {
        if (n < 0 || n >= (int)LEVELS.size() || n > unlocked) return;
        level = n;
        reset();
    }

    void newGame() {
        level = 0;
        reset();
    }

    // undo: go back to an earlier copy of this level, but keep stars, unlocked levels and pages
    void say(const std::string& m) { msg = m; }
    bool canUndo() const { return outcome != 1; }   // a won level stays won
    int  turnCount() const { return turn; }
    bool isOver() const { return gameOver; }
    void undoTo(Game prev) {
        prev.bestStars = bestStars;
        prev.unlocked = unlocked;
        prev.pagesGot = pagesGot;
        prev.spotted = prev.spotted || spotted;   // undo can't win back the "never spotted" star
        prev.alarms = std::max(prev.alarms, alarms);
        prev.hints = std::min(prev.hints, hints);
        prev.hintSeq = hintSeq;
        *this = prev;
        ev.clear();
        pageNew = false;
        msg = "Umbra rewinds time by one turn.";
        refresh();
    }

    // apply one key press: w/a/s/d move, x swap, f lamp, c pebble, z wait
    void act(char k) {
        ev.clear();
        pageNew = false;
        if (gameOver) return;
        bool tookTurn = false;
        switch (k) {
            case 'w': tookTurn = tryMove(0, -1); break;
            case 's': tookTurn = tryMove(0, 1);  break;
            case 'a': tookTurn = tryMove(-1, 0); break;
            case 'd': tookTurn = tryMove(1, 0);  break;
            case 'x': tookTurn = trySwap();      break;
            case 'f': tookTurn = tryToggleLamp(); break;
            case 'c': tookTurn = tryThrow();     break;
            case 'z': msg = "You wait."; tookTurn = true; break;
            case 'W': tookTurn = tryLeap(0, -1); break;
            case 'S': tookTurn = tryLeap(0, 1);  break;
            case 'A': tookTurn = tryLeap(-1, 0); break;
            case 'D': tookTurn = tryLeap(1, 0);  break;
            case 'b': tookTurn = trySmoke();     break;
            case 'v': tookTurn = tryDecoy();     break;
            case 'h': useHint();                 break;   // free action, no turn passes
            default: break;
        }
        if (!gameOver && tookTurn) {
            computeLight();
            endTurn();
        }
        refresh();
    }

    // the whole game state as JSON, for the web front end
    std::string toJson() const {
        std::ostringstream o;
        o << "{\"w\":" << width() << ",\"h\":" << height() << ",\"grid\":[";
        for (int y = 0; y < height(); y++) o << (y ? "," : "") << '"' << grid[y] << '"';
        o << "],\"bright\":[";
        for (int y = 0; y < height(); y++) {
            o << (y ? "," : "") << '[';
            for (int x = 0; x < width(); x++) o << (x ? "," : "") << (int)std::lround(bright[y][x] * 100);
            o << ']';
        }
        o << "],\"danger\":[";
        for (int y = 0; y < height(); y++) {
            o << (y ? "," : "") << '[';
            for (int x = 0; x < width(); x++) o << (x ? "," : "") << danger[y][x];
            o << ']';
        }
        o << "],\"player\":{\"x\":" << player.x << ",\"y\":" << player.y << "}"
          << ",\"shadow\":{\"valid\":" << (shadowValid ? "true" : "false") << ",\"x\":" << shadow.x << ",\"y\":" << shadow.y << "}"
          << ",\"guards\":[";
        for (size_t i = 0; i < guards.size(); i++) {
            const Guard& g = guards[i];
            char st = g.state == State::Chase ? 'C' : g.state == State::Investigate ? 'I' : g.state == State::Return ? 'R' : 'P';
            o << (i ? "," : "") << "{\"x\":" << g.pos.x << ",\"y\":" << g.pos.y << ",\"fx\":" << g.fx << ",\"fy\":" << g.fy
              << ",\"st\":\"" << st << "\",\"h\":" << (g.hound ? 1 : 0) << "}";
        }
        o << "],\"turn\":" << turn << ",\"cd\":" << swapCooldown << ",\"treasure\":" << (hasTreasure ? "true" : "false")
          << ",\"swaps\":" << swaps << ",\"outcome\":" << outcome << ",\"level\":" << level << ",\"levels\":" << (int)LEVELS.size() << ",\"pebbles\":" << pebbles
          << ",\"name\":\"" << jsonEscape(LEVEL_NAMES[level]) << "\",\"par\":" << LEVEL_PAR[level]
          << ",\"hasKey\":" << (hasKey ? "true" : "false") << ",\"spotted\":" << (spotted ? "true" : "false")
          << ",\"alarms\":" << alarms << ",\"stars\":" << stars << ",\"finalTurns\":" << finalTurns
          << ",\"unlocked\":" << unlocked << ",\"best\":[";
        for (size_t i = 0; i < bestStars.size(); i++) o << (i ? "," : "") << bestStars[i];
        o << "],\"names\":[";
        for (int i = 0; i < (int)LEVELS.size(); i++) o << (i ? "," : "") << '"' << jsonEscape(LEVEL_NAMES[i]) << '"';
        o << "],\"cams\":[";
        for (size_t i = 0; i < cams.size(); i++) {
            int fx, fy;
            camFace(cams[i], fx, fy);
            o << (i ? "," : "") << "{\"x\":" << cams[i].pos.x << ",\"y\":" << cams[i].pos.y << ",\"fx\":" << fx << ",\"fy\":" << fy
              << ",\"t\":" << (CAM_TURNS - turn % CAM_TURNS) << "}";
        }
        o << "],\"zone\":[";
        for (int y = 0; y < height(); y++) {
            o << (y ? "," : "") << '"';
            for (int x = 0; x < width(); x++) o << zone[y][x];
            o << '"';
        }
        o << "],\"smoke\":[";
        for (int y = 0; y < height(); y++) {
            o << (y ? "," : "") << '"';
            for (int x = 0; x < width(); x++) o << (char)('0' + std::min(9, smoke[y][x]));
            o << '"';
        }
        int gotCount = 0, pageTotal = 0;
        for (size_t i = 0; i < hasPage.size(); i++) { if (hasPage[i]) { pageTotal++; if (pagesGot[i]) gotCount++; } }
        o << "],\"hints\":" << hints << ",\"hintSeq\":" << hintSeq << ",\"hint\":{\"x\":" << hintPos.x << ",\"y\":" << hintPos.y << ",\"k\":" << hintKind
          << "},\"theme\":\"" << jsonEscape(LEVEL_THEME[level]) << "\",\"leapCd\":" << leapCd << ",\"smokes\":" << smokes << ",\"decoys\":" << decoys
          << ",\"decoy\":{\"x\":" << decoyPos.x << ",\"y\":" << decoyPos.y << ",\"left\":" << decoyLeft << "}"
          << ",\"pageHere\":" << (hasPage[level] ? "true" : "false") << ",\"pageGot\":" << (pagesGot[level] ? "true" : "false")
          << ",\"pageNew\":" << (pageNew ? "true" : "false") << ",\"pages\":" << gotCount << ",\"pageTotal\":" << pageTotal
          << ",\"pageList\":[";
        for (size_t i = 0; i < hasPage.size(); i++) o << (i ? "," : "") << ((hasPage[i] && pagesGot[i]) ? 1 : 0);
        o << "]"
          << ",\"ev\":\"" << ev << "\",\"evx\":" << evx << ",\"evy\":" << evy
          << ",\"difficulty\":" << DIFFICULTY << ",\"cfg\":{\"swap\":" << SWAP_COOLDOWN << ",\"leap\":" << LEAP_COOLDOWN
          << ",\"dark\":" << DARK_SIGHT << ",\"cam\":" << CAM_TURNS << ",\"hound\":" << HOUND_SENSE << ",\"smoke\":" << SMOKE_TURNS
          << ",\"hints\":" << HINTS_PER_LEVEL << ",\"pebbles\":" << START_PEBBLES << "}"
          << ",\"msg\":\"" << jsonEscape(msg) << "\"}";
        return o.str();
    }

private:
    // ----- level data (# wall, . floor, = bars, * lamp, o lamp off) -----
    std::vector<std::string> grid;
    std::vector<std::vector<bool>> lit;
    std::vector<std::vector<float>> bright;   // 0 = dark, 1 = right at a lamp
    std::vector<std::vector<int>> danger;     // tiles guards can see: 0 none, 6 close, 10 in view
    std::vector<Guard> guards;
    Pos  player;
    Pos  shadow;
    bool shadowValid = false;
    bool hasTreasure = false;
    bool running = true;
    bool gameOver = false;
    int  turn = 0;
    int  swapCooldown = 0;
    std::string msg;
    int  swaps = 0;
    int  level = 0;      // which level we are on
    int  pebbles = START_PEBBLES;    // pebbles left to throw
    int  lastDx = 0, lastDy = 1;   // direction you last moved (for throwing)
    int  outcome = 0;   // 0 playing, 1 escaped, 2 caught
    std::string ev;     // last event for the front end: "swap" or "gem"
    int  evx = 0, evy = 0;
    bool hasKey = false;     // picked up the key (K)
    bool spotted = false;    // a guard or camera has noticed you this level
    int  alarms = 0;
    int  stars = 0;
    int  finalTurns = 0;
    int  unlocked = 0;       // highest level you may start
    std::vector<int> bestStars;
    std::vector<Cam> cams;
    std::vector<std::vector<int>> smoke;   // turns of smoke left on each tile
    int  smokes = 0, decoys = 0, leapCd = 0, decoyLeft = 0;
    int  hints = 0, hintSeq = 0, hintKind = 0;   // Umbra's hints: left, how many used, what she points at
    Pos  hintPos;
    Pos  decoyPos;
    std::vector<bool> pagesGot, hasPage;   // ledger pages found (kept while the program runs)
    bool pageNew = false;
    std::vector<std::vector<int>> zone;   // tiles a camera is watching right now

    int width() const { return (int)grid[0].size(); }
    int height() const { return (int)grid.size(); }

    void loadLevel() {
        grid = LEVELS[level];

        // pull the moving things out of the map
        for (int y = 0; y < height(); y++) {
            for (int x = 0; x < width(); x++) {
                char c = grid[y][x];
                if (c == '@') {
                    player = {x, y};
                    grid[y][x] = '.';
                } else if (c == 'G' || c == 'V') {
                    Guard g;
                    g.pos = g.home = {x, y};
                    if (c == 'V') { g.fx = 0; g.fy = 1; }
                    guards.push_back(g);
                    grid[y][x] = '.';
                } else if (c == 'Z') {
                    Guard g;
                    g.pos = g.home = {x, y};
                    g.hound = true;
                    guards.push_back(g);
                    grid[y][x] = '.';
                } else if (c == 'T') {
                    cams.push_back(Cam{{x, y}, (x * 3 + y) % 4});   // the post stays in the map
                }
            }
        }
        lit.assign(height(), std::vector<bool>(width(), false));
        bright.assign(height(), std::vector<float>(width(), 0.0f));
        danger.assign(height(), std::vector<int>(width(), 0));
        zone.assign(height(), std::vector<int>(width(), 0));
        smoke.assign(height(), std::vector<int>(width(), 0));
        smokes = LEVEL_SMOKE[level] + EXTRA_SMOKE;
        decoys = LEVEL_DECOY[level] + EXTRA_DECOY;
        bool needsKey = false;
        for (const auto& row : grid)
            if (row.find('D') != std::string::npos) needsKey = true;
        msg = needsKey ? "The gem is behind a locked door. Find the key (K) first."
                       : "Slip past the guards. Grab the $ and reach E.";
    }

    // ----- small helpers -----
    bool inBounds(int x, int y) const {
        return y >= 0 && y < height() && x >= 0 && x < (int)grid[y].size();
    }
    bool isWall(int x, int y) const { return !inBounds(x, y) || grid[y][x] == '#' || grid[y][x] == 'D' || grid[y][x] == 'H'; }
    // can a person (guard or player) stand here?
    bool isPassable(int x, int y) const {
        return inBounds(x, y) && grid[y][x] != '#' && grid[y][x] != '=' && grid[y][x] != 'D' && grid[y][x] != 'T' &&
               grid[y][x] != 'H' && grid[y][x] != 'B' && grid[y][x] != '~';
    }
    int guardAt(int x, int y) const {
        for (int i = 0; i < (int)guards.size(); i++)
            if (guards[i].pos.x == x && guards[i].pos.y == y) return i;
        return -1;
    }

    // walks a straight line between two tiles; only solid walls block it
    // (light and sight pass through window bars)
    bool lineClear(Pos a, Pos b) const {
        int dx = std::abs(b.x - a.x), dy = std::abs(b.y - a.y);
        int sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
        int err = dx - dy;
        int x = a.x, y = a.y;
        while (!(x == b.x && y == b.y)) {
            int e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx)  { err += dx; y += sy; }
            if (!(x == b.x && y == b.y) && isWall(x, y)) return false;
        }
        return true;
    }

    // ----- lighting -----
    void computeLight() {
        for (auto& row : lit) std::fill(row.begin(), row.end(), false);
        for (auto& row : bright) std::fill(row.begin(), row.end(), 0.0f);
        for (int ly = 0; ly < height(); ly++) {
            for (int lx = 0; lx < width(); lx++) {
                if (grid[ly][lx] != '*') continue;
                for (int y = ly - LIGHT_RADIUS; y <= ly + LIGHT_RADIUS; y++) {
                    for (int x = lx - LIGHT_RADIUS; x <= lx + LIGHT_RADIUS; x++) {
                        if (!inBounds(x, y)) continue;
                        int d2 = (x - lx) * (x - lx) + (y - ly) * (y - ly);
                        if (d2 > LIGHT_RADIUS * LIGHT_RADIUS) continue;
                        if (lineClear({lx, ly}, {x, y})) {
                            lit[y][x] = true;
                            float v = 1.0f - std::sqrt((float)d2) / (LIGHT_RADIUS + 1);
                            if (v > bright[y][x]) bright[y][x] = v;
                        }
                    }
                }
            }
        }
        for (int y = 0; y < height(); y++)
            for (int x = 0; x < width(); x++)
                if (smoke[y][x] > 0) { lit[y][x] = false; bright[y][x] *= 0.25f; }
    }

    // ----- shadow: cast away from the nearest lamp that lights you -----
    void computeShadow() {
        shadowValid = false;
        double best = 1e9;
        int bx = 0, by = 0;
        for (int ly = 0; ly < height(); ly++) {
            for (int lx = 0; lx < width(); lx++) {
                if (grid[ly][lx] != '*') continue;
                double d = std::hypot(player.x - lx, player.y - ly);
                if (d == 0 || d > LIGHT_RADIUS) continue;
                if (!lineClear({lx, ly}, player)) continue;
                if (d < best) { best = d; bx = lx; by = ly; }
            }
        }
        if (best == 1e9) return;

        double dx = (player.x - bx) / best;
        double dy = (player.y - by) / best;
        Pos last = player;
        for (int k = 1; k <= SHADOW_LENGTH; k++) {
            int sx = (int)std::lround(player.x + dx * k);
            int sy = (int)std::lround(player.y + dy * k);
            if (isWall(sx, sy)) break;   // walls stop the shadow, bars do not
            last = {sx, sy};
        }
        if (last != player) {
            shadow = last;
            shadowValid = true;
        }
    }

    // ----- guards -----
    bool canSee(const Guard& g) const {
        int dx = player.x - g.pos.x, dy = player.y - g.pos.y;
        int manhattan = std::abs(dx) + std::abs(dy);
        double dist = std::hypot(dx, dy);

        if (manhattan <= 1) return true;                       // right next to you
        if (smoke[player.y][player.x] > 0) return false;      // smoke hides you, even from a hound's nose
        if (g.hound) return dist <= HOUND_SENSE && lineClear(g.pos, player);   // smells you, light or dark
        if (!lineClear(g.pos, player)) return false;           // walls block sight
        if (dist <= DARK_SIGHT) return true;                   // close enough to notice in the dark
        if (dist > VIEW_RANGE) return false;
        if (!lit[player.y][player.x]) return false;           // hidden in darkness
        return dx * g.fx + dy * g.fy > 0;                      // must be in front of the guard
    }

    // marks every tile a guard could currently see you on (for the red tiles in the UI)
    void computeDanger() {
        for (auto& row : danger) std::fill(row.begin(), row.end(), 0);
        for (auto& row : zone) std::fill(row.begin(), row.end(), 0);
        for (const auto& c : cams)
            for (int y = 0; y < height(); y++)
                for (int x = 0; x < width(); x++)
                    if (isPassable(x, y) && camCovers(c, x, y)) zone[y][x] = 1;
        for (const auto& g : guards) {
            for (int y = 0; y < height(); y++) {
                for (int x = 0; x < width(); x++) {
                    if (!isPassable(x, y)) continue;
                    int dx = x - g.pos.x, dy = y - g.pos.y;
                    double d = std::hypot(dx, dy);
                    if (g.hound) {
                        if (d <= HOUND_SENSE && lineClear(g.pos, {x, y})) danger[y][x] = std::max(danger[y][x], 8);
                        continue;
                    }
                    if (d > VIEW_RANGE || !lineClear(g.pos, {x, y})) continue;
                    if (smoke[y][x] > 0 && d > 1) continue;
                    if (d <= DARK_SIGHT) danger[y][x] = std::max(danger[y][x], 6);
                    else if (lit[y][x] && dx * g.fx + dy * g.fy > 0) danger[y][x] = 10;
                }
            }
        }
    }

    // ----- security cameras: sweep a 90 degree cone, turning a quarter every few turns -----
    void camFace(const Cam& c, int& fx, int& fy) const {
        static const int D[4][2] = {{1, 0}, {0, 1}, {-1, 0}, {0, -1}};
        int i = ((turn / CAM_TURNS) + c.phase) % 4;
        fx = D[i][0];
        fy = D[i][1];
    }

    bool camCovers(const Cam& c, int x, int y) const {
        int dx = x - c.pos.x, dy = y - c.pos.y;
        if (dx == 0 && dy == 0) return false;
        double d = std::hypot(dx, dy);
        if (d > CAM_RANGE) return false;
        int fx, fy;
        camFace(c, fx, fy);
        int along = dx * fx + dy * fy;
        int side = std::abs(dx * fy - dy * fx);
        if (along <= 0 || side > along) return false;           // outside the cone
        if (!lineClear(c.pos, {x, y})) return false;
        return d <= DARK_SIGHT || lit[y][x];                    // like guards: light or very close
    }

    void raiseAlarm(const Cam& c) {
        spotted = true;
        alarms++;
        ev = "alarm";
        evx = c.pos.x;
        evy = c.pos.y;
        msg = "A security camera spotted you! Every guard is heading your way.";
        for (auto& g : guards) {
            if (g.state == State::Chase) continue;
            g.state = State::Investigate;
            g.target = player;
            g.wait = SEARCH_TURNS;
        }
    }

    void refresh() {
        computeLight();
        computeShadow();
        computeDanger();
    }

    // breadth-first search: returns the first step on the shortest path
    Pos nextStep(Pos from, Pos to) const {
        if (from == to) return from;
        std::vector<std::vector<Pos>> parent(height(), std::vector<Pos>(width(), Pos{-1, -1}));
        std::vector<std::vector<bool>> seen(height(), std::vector<bool>(width(), false));
        std::queue<Pos> q;
        q.push(from);
        seen[from.y][from.x] = true;
        const int DX[4] = {1, -1, 0, 0};
        const int DY[4] = {0, 0, 1, -1};
        bool found = false;
        while (!q.empty() && !found) {
            Pos cur = q.front();
            q.pop();
            for (int i = 0; i < 4; i++) {
                int nx = cur.x + DX[i], ny = cur.y + DY[i];
                if (!isPassable(nx, ny) || seen[ny][nx]) continue;
                seen[ny][nx] = true;
                parent[ny][nx] = cur;
                if (nx == to.x && ny == to.y) { found = true; break; }
                q.push({nx, ny});
            }
        }
        if (!found) return from;
        Pos step = to;
        while (parent[step.y][step.x] != from) step = parent[step.y][step.x];
        return step;
    }

    void moveGuardTo(Guard& g, Pos p) {
        if (p == g.pos) return;
        if (guardAt(p.x, p.y) != -1) return;       // another guard is in the way
        if (p == player && g.state != State::Chase) return;
        g.fx = p.x - g.pos.x;
        g.fy = p.y - g.pos.y;
        g.pos = p;
    }

    void updateGuard(Guard& g) {
        if (canSee(g)) {
            if (g.state != State::Chase) spotted = true;
            g.state = State::Chase;
            g.target = player;
        } else if (g.state == State::Chase) {
            g.state = State::Investigate;   // lost you: go to where you were last seen
            g.wait = SEARCH_TURNS;
        }

        switch (g.state) {
            case State::Patrol: {
                if (!g.hound && turn % 2 != 0) break;   // patrolling guards move every other turn; hounds never stop
                int nx = g.pos.x + g.fx, ny = g.pos.y + g.fy;
                if (!isPassable(nx, ny) || guardAt(nx, ny) != -1) {
                    g.fx = -g.fx;
                    g.fy = -g.fy;
                    nx = g.pos.x + g.fx;
                    ny = g.pos.y + g.fy;
                }
                if (isPassable(nx, ny) && guardAt(nx, ny) == -1 && !(Pos{nx, ny} == player))
                    g.pos = {nx, ny};
                break;
            }
            case State::Chase:
                moveGuardTo(g, nextStep(g.pos, g.target));
                if (g.hound) moveGuardTo(g, nextStep(g.pos, g.target));   // hounds run two tiles a turn
                break;
            case State::Investigate:
                if (g.pos == g.target) {
                    if (--g.wait <= 0) g.state = State::Return;
                } else {
                    moveGuardTo(g, nextStep(g.pos, g.target));
                }
                break;
            case State::Return:
                if (g.pos == g.home) {
                    g.state = State::Patrol;
                } else {
                    moveGuardTo(g, nextStep(g.pos, g.home));
                }
                break;
        }
    }

    // makes nearby guards go and look at a spot
    void makeNoise(Pos at, int range = NOISE_RANGE) {
        for (auto& g : guards) {
            if (g.state == State::Chase) continue;
            int d = std::abs(g.pos.x - at.x) + std::abs(g.pos.y - at.y);
            if (d <= range) {
                g.state = State::Investigate;
                g.target = at;
                g.wait = SEARCH_TURNS;
            }
        }
    }

    // ----- player actions -----
    // what happens when you step (or swap) onto a tile
    void arrive() {
        char& t = grid[player.y][player.x];
        if (t == '$') {
            hasTreasure = true;
            t = '.';
            if (ev.empty()) ev = "gem";
            msg = "You grabbed the gem! Now reach the exit (E).";
        } else if (t == 'K') {
            hasKey = true;
            t = '.';
            if (ev.empty()) ev = "key";
            msg = "You found a key! Take it to the locked door (D).";
        } else if (t == 's' || t == 'y' || t == 'p') {
            if (t == 's') { smokes++; msg = "You found a smoke bomb! (B)"; }
            else if (t == 'y') { decoys++; msg = "You found a decoy! (V)"; }
            else { pebbles += 2; msg = "You found a bag of pebbles (+2)."; }
            t = '.';
            if (ev.empty()) { ev = "pickup"; evx = player.x; evy = player.y; }
        } else if (t == '^') {
            t = '_';
            int opened = 0;
            for (int y = 0; y < height(); y++)
                for (int x = 0; x < width(); x++)
                    if (grid[y][x] == 'H') { grid[y][x] = '.'; opened++; }
            if (ev.empty()) ev = "plate";
            msg = opened ? "Click! Somewhere, a gate swings open." : "Click. Nothing seems to happen.";
        } else if (t == 'L') {
            t = '.';
            pagesGot[level] = true;
            pageNew = true;
            msg = "You found a torn ledger page!";
        } else if (t == 'E') {
            if (hasTreasure) {
                gameOver = true;
                outcome = 1;
                finalTurns = turn + 1;
                stars = 1 + (finalTurns <= LEVEL_PAR[level] ? 1 : 0) + (!spotted ? 1 : 0);
                if (stars > bestStars[level]) bestStars[level] = stars;
                if (level + 1 < (int)LEVELS.size() && level + 1 > unlocked) unlocked = level + 1;
            } else {
                msg = "The exit is here, but you still need the gem ($).";
            }
        }
    }

    bool tryMove(int dx, int dy) {
        lastDx = dx;
        lastDy = dy;
        int nx = player.x + dx, ny = player.y + dy;
        if (inBounds(nx, ny) && grid[ny][nx] == 'D') {
            if (!hasKey) { msg = "Locked. You need the key (K) first."; return false; }
            grid[ny][nx] = '.';
            ev = "door";
            evx = nx;
            evy = ny;
            msg = "You unlock the door with the key.";
        } else if (!isPassable(nx, ny)) {
            if (inBounds(nx, ny) && grid[ny][nx] == '=') msg = "Window bars. You can't squeeze through, but your shadow can.";
            else if (inBounds(nx, ny) && grid[ny][nx] == 'T') msg = "A camera post blocks the way.";
            else msg = "A wall blocks the way.";
            return false;
        }
        if (guardAt(nx, ny) != -1) { msg = "A guard is in the way!"; return false; }
        player = {nx, ny};
        arrive();
        return true;
    }

    bool trySwap() {
        if (!shadowValid) { msg = "No shadow. Stand in lamplight to cast one."; return false; }
        if (swapCooldown > 0) { msg = "Swap isn't ready yet (" + std::to_string(swapCooldown) + " turns)."; return false; }
        if (!isPassable(shadow.x, shadow.y)) { msg = "Your shadow is over bars, a wall or a camera post. You can't land there."; return false; }
        if (guardAt(shadow.x, shadow.y) != -1) { msg = "A guard is standing on your shadow!"; return false; }

        Pos old = player;
        ev = "swap";
        evx = old.x;
        evy = old.y;
        swaps++;
        player = shadow;
        swapCooldown = SWAP_COOLDOWN + 1;
        makeNoise(old);
        msg = "You swap with your shadow. Guards heard something...";

        arrive();
        return true;
    }

    // throw a pebble up to 5 tiles the way you last moved; guards go and look
    bool tryThrow() {
        if (pebbles <= 0) { msg = "You are out of pebbles."; return false; }
        Pos land = player;
        for (int k = 1; k <= 5; k++) {
            int x = player.x + lastDx * k, y = player.y + lastDy * k;
            if (isWall(x, y)) break;       // pebbles fly through window bars
            land = {x, y};
        }
        if (land == player) { msg = "Nothing to throw at. Move toward open space first."; return false; }
        pebbles--;
        ev = "pebble";
        evx = land.x;
        evy = land.y;
        makeNoise(land);
        msg = "You toss a pebble. Guards go to check it out.";
        return true;
    }

    // leap two tiles in a direction, over a crate, a chasm, a guard or just open floor
    bool tryLeap(int dx, int dy) {
        lastDx = dx;
        lastDy = dy;
        if (leapCd > 0) { msg = "Your legs aren't ready to leap yet (" + std::to_string(leapCd) + " turns)."; return false; }
        int mx = player.x + dx, my = player.y + dy, nx = player.x + 2 * dx, ny = player.y + 2 * dy;
        if (!inBounds(mx, my) || !inBounds(nx, ny)) { msg = "Nowhere to leap to."; return false; }
        char m = grid[my][mx];
        if (m == '#' || m == 'D' || m == 'H' || m == 'T' || m == '=') { msg = "That's too tall to leap over."; return false; }
        if (!isPassable(nx, ny)) { msg = "You can't land there."; return false; }
        if (guardAt(nx, ny) != -1) { msg = "A guard is standing where you would land!"; return false; }
        bool overGuard = guardAt(mx, my) != -1;
        player = {nx, ny};
        leapCd = LEAP_COOLDOWN + 1;
        ev = "leap";
        evx = mx;
        evy = my;
        msg = overGuard ? "You vault right over the guard!" : (m == '~' ? "You leap across the chasm." : (m == 'B' ? "You vault the crate." : "You leap."));
        makeNoise(player, 4);
        arrive();
        return true;
    }

    // Umbra points at your next goal: key, then gem (or the floor switch if the gem is shut away), then the exit
    void useHint() {
        if (hints <= 0) { msg = "Umbra has no hints left on this level."; return; }
        auto find = [&](char c, Pos& out) {
            for (int y = 0; y < height(); y++)
                for (int x = 0; x < width(); x++)
                    if (grid[y][x] == c) { out = {x, y}; return true; }
            return false;
        };
        auto reachable = [&](Pos to) {   // leaps are assumed: crates and chasms don't count as walls here
            std::vector<std::vector<bool>> seen(height(), std::vector<bool>(width(), false));
            std::queue<Pos> q;
            q.push(player);
            seen[player.y][player.x] = true;
            const int DX[4] = {1, -1, 0, 0}, DY[4] = {0, 0, 1, -1};
            while (!q.empty()) {
                Pos c = q.front();
                q.pop();
                if (c == to) return true;
                for (int i = 0; i < 4; i++) {
                    int nx = c.x + DX[i], ny = c.y + DY[i];
                    if (!inBounds(nx, ny) || seen[ny][nx]) continue;
                    char ch = grid[ny][nx];
                    if (ch == '#' || ch == '=' || ch == 'T' || ch == 'H' || (ch == 'D' && !hasKey)) continue;
                    seen[ny][nx] = true;
                    q.push({nx, ny});
                }
            }
            return false;
        };
        Pos t, gem, plate;
        int kind = 0;
        if (!hasKey && find('K', t)) kind = 1;
        else if (!hasTreasure && find('$', gem)) {
            if (find('^', plate) && !reachable(gem)) { t = plate; kind = 4; }
            else { t = gem; kind = 2; }
        } else if (find('E', t)) kind = 3;
        if (kind == 0) { msg = "Umbra has nothing to point at."; return; }
        hints--;
        hintSeq++;
        hintPos = t;
        hintKind = kind;
        static const char* WHAT[] = {"", "the key", "the gem", "the exit", "the floor switch"};
        msg = std::string("Umbra points toward ") + WHAT[kind] + ". Hints left: " + std::to_string(hints) + ".";
    }

    // smoke bomb: a cloud around you hides you from guards and cameras for a few turns
    bool trySmoke() {
        if (smokes <= 0) { msg = "You have no smoke bombs."; return false; }
        smokes--;
        for (int y = player.y - SMOKE_RADIUS; y <= player.y + SMOKE_RADIUS; y++)
            for (int x = player.x - SMOKE_RADIUS; x <= player.x + SMOKE_RADIUS; x++)
                if (inBounds(x, y) && !isWall(x, y) && std::hypot(x - player.x, y - player.y) <= SMOKE_RADIUS + 0.2)
                    smoke[y][x] = SMOKE_TURNS + 1;
        ev = "smoke";
        evx = player.x;
        evy = player.y;
        msg = "Smoke fills the air. Guards can't see you inside it.";
        return true;
    }

    // decoy: a fake Wren lands up to 4 tiles away the way you last moved; guards cluster around it
    bool tryDecoy() {
        if (decoys <= 0) { msg = "You have no decoys."; return false; }
        Pos land = player;
        for (int k = 1; k <= 4; k++) {
            int x = player.x + lastDx * k, y = player.y + lastDy * k;
            if (isWall(x, y)) break;
            if (isPassable(x, y)) land = {x, y};
        }
        if (land == player) { msg = "No room to place a decoy that way. Move toward open space first."; return false; }
        decoys--;
        decoyPos = land;
        decoyLeft = DECOY_TURNS;
        ev = "decoy";
        evx = land.x;
        evy = land.y;
        makeNoise(land, 12);
        msg = "You toss out a decoy. Guards rush to it.";
        return true;
    }

    bool tryToggleLamp() {
        for (int dy = -1; dy <= 1; dy++) {
            for (int dx = -1; dx <= 1; dx++) {
                int x = player.x + dx, y = player.y + dy;
                if (!inBounds(x, y)) continue;
                if (grid[y][x] == '*') {
                    grid[y][x] = 'o';
                    msg = "You snuff the lamp. Guards nearby heard that.";
                    makeNoise({x, y});
                    return true;
                }
                if (grid[y][x] == 'o') {
                    grid[y][x] = '*';
                    msg = "You relight the lamp.";
                    return true;
                }
            }
        }
        msg = "No lamp next to you.";
        return false;
    }

    // ----- one full turn -----
    void endTurn() {
        if (decoyLeft > 0) {
            for (auto& g : guards) {
                if (g.state == State::Chase) continue;
                int d = std::abs(g.pos.x - decoyPos.x) + std::abs(g.pos.y - decoyPos.y);
                if (d <= 12) { g.state = State::Investigate; g.target = decoyPos; g.wait = SEARCH_TURNS; }
            }
            decoyLeft--;
        }
        for (auto& g : guards) updateGuard(g);
        if (swapCooldown > 0) swapCooldown--;
        if (leapCd > 0) leapCd--;
        for (auto& row : smoke)
            for (auto& v : row)
                if (v > 0) v--;
        turn++;

        for (const auto& c : cams) {
            if (camCovers(c, player.x, player.y)) {
                raiseAlarm(c);
                break;
            }
        }

        for (const auto& g : guards) {
            int d = std::abs(g.pos.x - player.x) + std::abs(g.pos.y - player.y);
            if (g.state == State::Chase && d <= 1) {
                gameOver = true;
                outcome = 2;
                return;
            }
        }
    }
};

// ============================================================
//  Tiny web server: serves index.html and a JSON game API
// ============================================================
// ============================================================
//  Level files: levels/*.txt are loaded when the game starts.
//  If the folder is missing or has no valid files, the built-in levels are used.
// ============================================================
static int bfsLen(const std::vector<std::string>& rows, Pos src, Pos dst, bool doorOpen) {
    int H = (int)rows.size(), W = (int)rows[0].size();
    std::vector<std::vector<int>> dist(H, std::vector<int>(W, -1));
    std::queue<Pos> q;
    q.push(src);
    dist[src.y][src.x] = 0;
    const int DX[4] = {1, -1, 0, 0};
    const int DY[4] = {0, 0, 1, -1};
    while (!q.empty()) {
        Pos c = q.front();
        q.pop();
        if (c == dst) return dist[c.y][c.x];
        for (int i = 0; i < 4; i++) {
            int nx = c.x + DX[i], ny = c.y + DY[i];
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || dist[ny][nx] != -1) continue;
            char ch = rows[ny][nx];
            if (ch == '#' || ch == 'T' || (ch == 'D' && !doorOpen)) continue;   // bars, crates, chasms and gates count as open here: the real game lets you leap, swap or press a plate
            dist[ny][nx] = dist[c.y][c.x] + 1;
            q.push({nx, ny});
        }
    }
    return -1;
}

// a fair number of turns for the 2nd star; -1 means the level can't be finished
static int levelPar(const std::vector<std::string>& rows) {
    Pos s, t, e, k;
    bool hasKey = false;
    for (int y = 0; y < (int)rows.size(); y++) {
        for (int x = 0; x < (int)rows[y].size(); x++) {
            if (rows[y][x] == '@') s = {x, y};
            else if (rows[y][x] == '$') t = {x, y};
            else if (rows[y][x] == 'E') e = {x, y};
            else if (rows[y][x] == 'K') { k = {x, y}; hasKey = true; }
        }
    }
    int total;
    if (hasKey) {
        int a = bfsLen(rows, s, k, false), b = bfsLen(rows, k, t, true), c = bfsLen(rows, t, e, true);
        if (a < 0 || b < 0 || c < 0) return -1;
        total = a + b + c;
    } else {
        int a = bfsLen(rows, s, t, false), c = bfsLen(rows, t, e, false);
        if (a < 0 || c < 0) return -1;
        total = a + c;
    }
    return std::max(30, (int)std::lround(total * 1.7 / 5.0) * 5);
}

static std::string trimSpaces(std::string v) {
    size_t a = v.find_first_not_of(" \t");
    if (a == std::string::npos) return "";
    size_t b = v.find_last_not_of(" \t");
    return v.substr(a, b - a + 1);
}

static bool readLevelFile(const std::string& path, std::string& name, int& par, int& smokes, int& decoys, std::string& theme, std::vector<std::string>& rows, std::string& err) {
    std::ifstream f(path);
    if (!f) { err = "could not open the file"; return false; }
    name.clear();
    par = 0;
    smokes = 0;
    decoys = 0;
    theme.clear();
    rows.clear();
    std::string line;
    while (std::getline(f, line)) {
        while (!line.empty() && (line.back() == '\r' || line.back() == '\n')) line.pop_back();
        if (line.empty() || line.rfind("//", 0) == 0) continue;
        if (line.rfind("name:", 0) == 0) { name = trimSpaces(line.substr(5)); continue; }
        if (line.rfind("par:", 0) == 0) { par = std::atoi(line.c_str() + 4); continue; }
        if (line.rfind("smoke:", 0) == 0) { smokes = std::atoi(line.c_str() + 6); continue; }
        if (line.rfind("decoy:", 0) == 0) { decoys = std::atoi(line.c_str() + 6); continue; }
        if (line.rfind("theme:", 0) == 0) { theme = trimSpaces(line.substr(6)); continue; }
        rows.push_back(line);
    }
    if (rows.size() != 10) { err = "needs exactly 10 map rows (found " + std::to_string(rows.size()) + ")"; return false; }
    int at = 0, gem = 0, ex = 0, plates = 0, gates = 0;
    const std::string allowed = "#.=*o@$EKDTGVZB~^HL_syp";
    for (int y = 0; y < 10; y++) {
        if (rows[y].size() != 40) { err = "map row " + std::to_string(y + 1) + " has " + std::to_string(rows[y].size()) + " characters, it needs 40"; return false; }
        for (char c : rows[y]) {
            if (allowed.find(c) == std::string::npos) { err = std::string("unknown character '") + c + "' in map row " + std::to_string(y + 1); return false; }
            if (c == '^') plates++;
            if (c == 'H') gates++;
            if (c == '@') at++;
            if (c == '$') gem++;
            if (c == 'E') ex++;
        }
    }
    if (at != 1 || gem != 1 || ex != 1) { err = "needs exactly one @ (start), one $ (gem) and one E (exit)"; return false; }
    if (gates > 0 && plates == 0) { err = "has a gate (H) but no pressure plate (^) to open it"; return false; }
    int fair = levelPar(rows);
    if (fair < 0) { err = "can't be completed: walls or a locked door with no key block the way"; return false; }
    if (par <= 0) par = fair;
    if (name.empty()) name = std::filesystem::path(path).stem().string();
    return true;
}

static void loadLevelFiles() {
    namespace fs = std::filesystem;
    std::error_code ec;
    if (!fs::is_directory("levels", ec)) {
        std::cout << "No levels folder found, using the built-in levels.\n";
        return;
    }
    std::vector<std::string> files;
    for (const auto& e : fs::directory_iterator("levels", ec))
        if (e.is_regular_file() && e.path().extension() == ".txt") files.push_back(e.path().string());
    std::sort(files.begin(), files.end());

    std::vector<std::vector<std::string>> lv;
    std::vector<std::string> names;
    std::vector<int> pars, sm, dc;
    std::vector<std::string> th;
    for (const auto& f : files) {
        std::string name, err;
        int par = 0, smk = 0, dec = 0;
        std::string theme;
        std::vector<std::string> rows;
        if (readLevelFile(f, name, par, smk, dec, theme, rows, err)) {
            th.push_back(theme);
            lv.push_back(rows);
            sm.push_back(smk);
            dc.push_back(dec);
            names.push_back(name);
            pars.push_back(par);
        } else {
            std::cout << "Skipping " << f << ": " << err << "\n";
        }
    }
    if (lv.empty()) {
        std::cout << "No valid level files, using the built-in levels.\n";
        return;
    }
    LEVELS = lv;
    LEVEL_NAMES = names;
    LEVEL_PAR = pars;
    LEVEL_SMOKE = sm;
    LEVEL_DECOY = dc;
    LEVEL_THEME = th;
    std::cout << "Loaded " << lv.size() << " levels from the levels folder.\n";
}

static std::string contentType(const std::string& path) {
    size_t d = path.find_last_of('.');
    if (d == std::string::npos) return "";
    std::string e = path.substr(d);
    for (auto& c : e) c = (char)std::tolower((unsigned char)c);
    if (e == ".css") return "text/css; charset=utf-8";
    if (e == ".js") return "application/javascript; charset=utf-8";
    if (e == ".json") return "application/json; charset=utf-8";
    if (e == ".html") return "text/html; charset=utf-8";
    if (e == ".png") return "image/png";
    if (e == ".jpg" || e == ".jpeg") return "image/jpeg";
    if (e == ".svg") return "image/svg+xml";
    if (e == ".txt" || e == ".md") return "text/plain; charset=utf-8";
    return "";   // anything else (like main.cpp) is never served
}

static std::string readFile(const std::string& path, bool& ok) {
    std::ifstream f(path, std::ios::binary);
    ok = f.good();
    std::stringstream ss;
    ss << f.rdbuf();
    return ss.str();
}

static std::string makeResponse(const std::string& status, const std::string& type, const std::string& body) {
    return "HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + std::to_string(body.size()) +
           "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n" + body;
}

static std::vector<Game> undoHistory;   // earlier copies of the current level, newest last

static std::string handleRequest(Game& game, const std::string& request) {
    size_t sp1 = request.find(' ');
    size_t sp2 = request.find(' ', sp1 + 1);
    if (sp1 == std::string::npos || sp2 == std::string::npos) return makeResponse("400 Bad Request", "text/plain", "Bad request");
    std::string target = request.substr(sp1 + 1, sp2 - sp1 - 1);

    std::string path = target, query;
    size_t q = target.find('?');
    if (q != std::string::npos) {
        path = target.substr(0, q);
        query = target.substr(q + 1);
    }

    if (path == "/" || path == "/index.html") {
        bool ok = false;
        std::string html = readFile("index.html", ok);
        if (!ok) return makeResponse("404 Not Found", "text/plain", "index.html not found. Put it in the same folder as the game program and run the game from that folder.");
        return makeResponse("200 OK", "text/html; charset=utf-8", html);
    }
    if (path == "/api/next" || path == "/api/level" || path == "/api/new" || path == "/api/restart" || path == "/api/difficulty") undoHistory.clear();
    if (path == "/api/difficulty") {
        size_t k = query.find("d=");
        if (k != std::string::npos) applyDifficulty(std::atoi(query.c_str() + k + 2));
        game.reset();
        game.say(std::string("Difficulty: ") + DIFFICULTY_NAMES[DIFFICULTY] + ". The level starts over.");
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/api/state") return makeResponse("200 OK", "application/json", game.toJson());
    if (path == "/api/next") {
        game.nextLevel();
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/api/level") {
        size_t k = query.find("n=");
        if (k != std::string::npos) game.gotoLevel(std::atoi(query.c_str() + k + 2));
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/api/new") {
        game.newGame();
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/api/restart") {
        game.reset();
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/api/act") {
        size_t k = query.find("k=");
        if (k != std::string::npos && k + 2 < query.size()) {
            Game before = game;
            game.act(query[k + 2]);
            if (game.turnCount() != before.turnCount() || game.isOver() != before.isOver()) {
                undoHistory.push_back(before);
                if ((int)undoHistory.size() > UNDO_STEPS) undoHistory.erase(undoHistory.begin());
            }
        }
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/api/undo") {
        if (!undoHistory.empty() && game.canUndo()) {
            game.undoTo(undoHistory.back());
            undoHistory.pop_back();
        }
        return makeResponse("200 OK", "application/json", game.toJson());
    }
    if (path == "/favicon.ico") return makeResponse("204 No Content", "text/plain", "");

    // other files in the game folder (css, js, story data, images)
    std::string type = contentType(path);
    if (!type.empty() && path[0] == '/' && path.find("..") == std::string::npos && path.find('\\') == std::string::npos) {
        bool ok = false;
        std::string body = readFile(path.substr(1), ok);
        if (ok) return makeResponse("200 OK", type, body);
    }
    return makeResponse("404 Not Found", "text/plain", "Not found");
}

int main(int argc, char** argv) {
    int port = argc > 1 ? std::atoi(argv[1]) : 8080;
    std::cout << std::unitbuf;   // show messages immediately
    loadLevelFiles();

#ifdef _WIN32
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        std::cerr << "Could not start Winsock.\n";
        return 1;
    }
#else
    std::signal(SIGPIPE, SIG_IGN);
#endif

    sock_t server = socket(AF_INET, SOCK_STREAM, 0);
    if (server == BAD_SOCK) {
        std::cerr << "Could not create a socket.\n";
        return 1;
    }
    int yes = 1;
    setsockopt(server, SOL_SOCKET, SO_REUSEADDR, (const char*)&yes, sizeof(yes));

    sockaddr_in addr;
    std::memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);   // only this computer can connect
    addr.sin_port = htons((unsigned short)port);
    if (bind(server, (sockaddr*)&addr, sizeof(addr)) != 0 || listen(server, 8) != 0) {
        std::cerr << "Could not listen on port " << port << ". Is the game already running?\n";
        return 1;
    }

    std::cout << "Shadow Swap is running. Open http://localhost:" << port << " in your browser.\n"
              << "Close this window (or press Ctrl+C) to stop the game.\n";
#ifdef _WIN32
    std::system(("start http://localhost:" + std::to_string(port)).c_str());
#endif

    Game game;
    while (true) {
        sock_t client = accept(server, nullptr, nullptr);
        if (client == BAD_SOCK) continue;

        std::string request;
        char buf[4096];
        while (request.find("\r\n\r\n") == std::string::npos && request.size() < 16384) {
            int n = (int)recv(client, buf, sizeof(buf), 0);
            if (n <= 0) break;
            request.append(buf, n);
        }

        if (!request.empty()) {
            std::string response = handleRequest(game, request);
            size_t sent = 0;
            while (sent < response.size()) {
                int n = (int)send(client, response.data() + sent, (int)(response.size() - sent), 0);
                if (n <= 0) break;
                sent += n;
            }
        }
        CLOSE_SOCK(client);
    }
    return 0;
}