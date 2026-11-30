/* One Java solution for each object design problem, shown once the problem is solved.
   Keys are the names in lld-problems.js. Each one compiles as a single file (Java 17+). */
window.LLD.code = {
  'Parking lot': String.raw`
import java.time.*;
import java.util.*;

enum Kind { BIKE, CAR, TRUCK }
record Vehicle(Kind kind, String plate) {}
record Spot(int id, Kind fits) {}
record Ticket(Vehicle vehicle, Spot spot, Instant start) {}

// Factory: the only switch on vehicle type
class Vehicles {
    static Vehicle create(String type, String plate) {
        return switch (type) {
            case "bike" -> new Vehicle(Kind.BIKE, plate);
            case "car" -> new Vehicle(Kind.CAR, plate);
            case "truck" -> new Vehicle(Kind.TRUCK, plate);
            default -> throw new IllegalArgumentException(type);
        };
    }
}

// Strategy: how a spot is chosen
interface SpotRule { Optional<Spot> pick(Collection<Spot> free, Vehicle v); }

class Nearest implements SpotRule {
    public Optional<Spot> pick(Collection<Spot> free, Vehicle v) {
        return free.stream().filter(s -> s.fits() == v.kind())
                   .min(Comparator.comparingInt(Spot::id));
    }
}

// Decorator: surcharges wrap any fee
interface Fee { long paise(Ticket t, Instant end); }

class Hourly implements Fee {
    public long paise(Ticket t, Instant end) {
        long minutes = Duration.between(t.start(), end).toMinutes();
        return Math.max(1, (minutes + 59) / 60) * 40_00;
    }
}
record Weekend(Fee base) implements Fee {
    public long paise(Ticket t, Instant end) { return base.paise(t, end) * 3 / 2; }
}
record LostTicket(Fee base) implements Fee {
    public long paise(Ticket t, Instant end) { return base.paise(t, end) + 200_00; }
}

// Observer: signs listen, the lot does not know them
interface Sign { void show(int free); }

class ParkingLot {
    private final Set<Spot> free;
    private final SpotRule rule;
    private final List<Sign> signs;

    ParkingLot(Collection<Spot> spots, SpotRule rule, List<Sign> signs) {
        this.free = new HashSet<>(spots);
        this.rule = rule;
        this.signs = List.copyOf(signs);
    }
    // Mutex: choosing and taking a spot is one step
    synchronized Optional<Ticket> park(Vehicle v, Instant now) {
        Optional<Spot> spot = rule.pick(free, v);
        spot.ifPresent(s -> { free.remove(s); update(); });
        return spot.map(s -> new Ticket(v, s, now));
    }
    synchronized void leave(Ticket t) {
        if (free.add(t.spot())) update();
    }
    private void update() { signs.forEach(s -> s.show(free.size())); }
}`,

  'Elevator': String.raw`
import java.util.*;

// Command: a button press is an object that can wait or be dropped
record Press(int floor) {}

// State: each state allows only what is safe
enum Mode {
    IDLE, MOVING, OPEN;
    boolean canMove() { return this != OPEN; }
}

class Car {
    int floor;
    private Mode mode = Mode.IDLE;
    private boolean up = true;
    // Priority queues: the next stop in the direction of travel
    private final PriorityQueue<Integer> above = new PriorityQueue<>();
    private final PriorityQueue<Integer> below =
        new PriorityQueue<>(Comparator.reverseOrder());

    Car(int floor) { this.floor = floor; }

    void add(int f) {
        PriorityQueue<Integer> side = f >= floor ? above : below;
        if (!side.contains(f)) side.add(f);
    }
    Mode mode() { return mode; }
    int load() { return above.size() + below.size(); }

    void step() {
        if (!mode.canMove()) { mode = Mode.IDLE; return; } // close the doors first
        if (load() == 0) { mode = Mode.IDLE; return; }
        if (up && above.isEmpty()) up = false;
        else if (!up && below.isEmpty()) up = true;
        PriorityQueue<Integer> side = up ? above : below;
        int stop = side.peek();
        if (stop == floor) { side.poll(); mode = Mode.OPEN; return; }
        mode = Mode.MOVING;
        floor += Integer.signum(stop - floor);
    }
}

// Strategy: which car answers
interface Dispatch { Car choose(List<Car> cars, int floor); }

class NearestCar implements Dispatch {
    public Car choose(List<Car> cars, int floor) {
        return Collections.min(cars, Comparator
            .comparingInt((Car c) -> Math.abs(c.floor - floor))
            .thenComparingInt(Car::load));
    }
}

class Panel {
    private final Deque<Press> waiting = new ArrayDeque<>();
    private final List<Car> cars;
    private final Dispatch dispatch;

    Panel(List<Car> cars, Dispatch dispatch) {
        this.cars = cars;
        this.dispatch = dispatch;
    }
    void press(int floor) { waiting.add(new Press(floor)); }
    void cancel(int floor) { waiting.remove(new Press(floor)); }

    void tick() {
        while (!waiting.isEmpty()) {
            int floor = waiting.poll().floor();
            dispatch.choose(cars, floor).add(floor);
        }
        cars.forEach(Car::step);
    }
}`,

  'Vending machine': String.raw`
import java.util.*;

class Slot {
    final String item;
    final int price;
    int stock;
    Slot(String item, int price, int stock) {
        this.item = item; this.price = price; this.stock = stock;
    }
}

// Chain of responsibility: each coin takes its share, the next takes the rest
class Coin {
    private final int value;
    private final Coin next;
    Coin(int value, Coin next) { this.value = value; this.next = next; }

    List<Integer> change(int amount) {
        List<Integer> out = new ArrayList<>(Collections.nCopies(amount / value, value));
        int rest = amount % value;
        if (rest > 0) {
            if (next == null) throw new IllegalStateException("No change for " + rest);
            out.addAll(next.change(rest));
        }
        return out;
    }
}

// Observer: restocking listens, a sale does not wait for it
interface StockListener { void low(String code, int left); }

// State: an action that is not allowed has no code to run
interface State {
    default State insert(Machine m, int coin) { throw new IllegalStateException(); }
    default State select(Machine m, String code) { throw new IllegalStateException(); }
    default State refund(Machine m) { throw new IllegalStateException(); }
}

class Idle implements State {
    public State insert(Machine m, int coin) { m.credit += coin; return new HasMoney(); }
}

class HasMoney implements State {
    public State insert(Machine m, int coin) { m.credit += coin; return this; }

    public State select(Machine m, String code) {
        Slot s = m.slots.get(code);
        if (s == null || s.stock == 0 || s.price > m.credit) return this;
        List<Integer> change = m.coins.change(m.credit - s.price); // before anything moves
        s.stock--;
        m.credit = 0;
        m.out.add(s.item);
        m.tray.addAll(change);
        if (s.stock <= 1) m.listeners.forEach(l -> l.low(code, s.stock));
        return new Idle();
    }
    public State refund(Machine m) {
        m.tray.addAll(m.coins.change(m.credit));
        m.credit = 0;
        return new Idle();
    }
}

class Machine {
    final Map<String, Slot> slots = new HashMap<>(); // Hash map: code to slot
    final Coin coins = new Coin(10, new Coin(5, new Coin(2, new Coin(1, null))));
    final List<StockListener> listeners = new ArrayList<>();
    final List<String> out = new ArrayList<>();
    final List<Integer> tray = new ArrayList<>();
    int credit;
    private State state = new Idle();

    void insert(int coin) { state = state.insert(this, coin); }
    void select(String code) { state = state.select(this, code); }
    void refund() { state = state.refund(this); }
}`,

  'LRU cache': String.raw`
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;

// Strategy: what to drop, separate from how to store
interface Eviction<K> {
    void used(K key);
    void removed(K key);
    K victim();
}

class Lru<K> implements Eviction<K> {
    private class Node {
        K key;
        Node prev, next;
    }
    // Linked list: newest after head, oldest before tail
    private final Node head = new Node(), tail = new Node();
    private final Map<K, Node> at = new HashMap<>();

    Lru() { head.next = tail; tail.prev = head; }

    public void used(K key) {
        Node n = at.get(key);
        if (n == null) {
            n = new Node();
            n.key = key;
            at.put(key, n);
        } else {
            unlink(n);
        }
        n.next = head.next;
        n.prev = head;
        head.next.prev = n;
        head.next = n;
    }
    public void removed(K key) {
        Node n = at.remove(key);
        if (n != null) unlink(n);
    }
    public K victim() { return tail.prev.key; }

    private void unlink(Node n) {
        n.prev.next = n.next;
        n.next.prev = n.prev;
    }
}

class Cache<K, V> {
    private final int capacity;
    private final Eviction<K> eviction;
    private final Map<K, V> values = new HashMap<>(); // Hash map: find in O(1)
    private final ReentrantLock lock = new ReentrantLock(); // Mutex

    Cache(int capacity, Eviction<K> eviction) {
        if (capacity < 1) throw new IllegalArgumentException("capacity");
        this.capacity = capacity;
        this.eviction = eviction;
    }

    Optional<V> get(K key) {
        lock.lock(); // a read changes the order, so it locks too
        try {
            V v = values.get(key);
            if (v != null) eviction.used(key);
            return Optional.ofNullable(v);
        } finally { lock.unlock(); }
    }

    void put(K key, V value) {
        Objects.requireNonNull(value);
        lock.lock();
        try {
            if (!values.containsKey(key) && values.size() == capacity) {
                K old = eviction.victim();
                values.remove(old);
                eviction.removed(old);
            }
            values.put(key, value);
            eviction.used(key);
        } finally { lock.unlock(); }
    }
}`,

  'Logger': String.raw`
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;

enum Level { DEBUG, INFO, ERROR }
record Line(Level level, String text) {}

// Chain of responsibility: each filter drops the line or passes it on
abstract class Filter {
    private Filter next;
    Filter then(Filter next) { this.next = next; return this; }
    boolean accept(Line l) { return passes(l) && (next == null || next.accept(l)); }
    protected abstract boolean passes(Line l);
}

class MinLevel extends Filter {
    private final Level min;
    MinLevel(Level min) { this.min = min; }
    protected boolean passes(Line l) { return l.level().compareTo(min) >= 0; }
}

// Decorator: extras wrap a format and combine freely
interface Format { String of(Line l); }

record Plain() implements Format {
    public String of(Line l) { return l.level() + " " + l.text(); }
}
record Timed(Format base) implements Format {
    public String of(Line l) { return Instant.now() + " " + base.of(l); }
}
record Tagged(Format base, String id) implements Format {
    public String of(Line l) { return "[" + id + "] " + base.of(l); }
}

// Observer: file, console and remote all subscribe
interface Sink { void write(String s); }

// Singleton: one logger, so one owner of each file
final class Logger {
    private static final Logger INSTANCE = new Logger();
    static Logger get() { return INSTANCE; }

    private final List<Sink> sinks = new CopyOnWriteArrayList<>();
    // Blocking queue: the caller never waits for a disk
    private final BlockingQueue<String> queue = new LinkedBlockingQueue<>(10_000);
    private volatile Filter filter = new MinLevel(Level.INFO);
    private volatile Format format = new Timed(new Plain());

    private Logger() {
        Thread writer = new Thread(this::drain, "log-writer");
        writer.setDaemon(true);
        writer.start();
    }
    void add(Sink s) { sinks.add(s); }
    void use(Filter f, Format m) { filter = f; format = m; }

    void log(Level level, String text) {
        Line line = new Line(level, text);
        if (!filter.accept(line)) return;
        String s = format.of(line);
        if (queue.offer(s) || level != Level.ERROR) return; // full: drop the small lines
        try { queue.put(s); }                               // and wait to keep an error
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    private void drain() {
        try {
            while (true) {
                String s = queue.take();
                for (Sink sink : sinks) {
                    try { sink.write(s); }
                    catch (RuntimeException e) { System.err.println("Sink failed: " + e); }
                }
            }
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}`,

  'Notifier': String.raw`
import java.util.*;

// Builder: named steps instead of nine arguments
record Message(String id, String to, String subject, String body) {
    static Builder to(String to) { return new Builder(to); }

    static class Builder {
        private final String to;
        private String subject = "", body = "";
        private Builder(String to) { this.to = to; }
        Builder subject(String s) { subject = s; return this; }
        Builder body(String s) { body = s; return this; }
        Message build() {
            if (body.isBlank()) throw new IllegalStateException("A message needs a body");
            return new Message(UUID.randomUUID().toString(), to, subject, body);
        }
    }
}

interface Channel { void send(Message m); }

// Provider SDKs: their names, not yours
class MailSdk { void dispatch(String key, String rcpt, String head, String html) {} }
class SmsSdk { void push(String ref, String number, String text) {} }

// Adapter: each provider fits your interface
record Email(MailSdk sdk) implements Channel {
    public void send(Message m) { sdk.dispatch(m.id(), m.to(), m.subject(), m.body()); }
}
record Sms(SmsSdk sdk) implements Channel {
    public void send(Message m) { sdk.push(m.id(), m.to(), m.body()); }
}

// Decorator: one retry loop, around any channel
record Retry(Channel inner, int times) implements Channel {
    public void send(Message m) {
        for (int i = 1; ; i++) {
            try { inner.send(m); return; } // the ID makes a second send safe
            catch (RuntimeException e) { if (i >= times) throw e; }
        }
    }
}
class Throttle implements Channel {
    private final Channel inner;
    private final long gapMs;
    private long next;
    Throttle(Channel inner, long gapMs) { this.inner = inner; this.gapMs = gapMs; }

    public synchronized void send(Message m) {
        try { Thread.sleep(Math.max(0, next - System.currentTimeMillis())); }
        catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
        next = System.currentTimeMillis() + gapMs;
        inner.send(m);
    }
}

// Factory: the only place that knows every channel
class Channels {
    static Channel of(String kind) {
        Channel c = switch (kind) {
            case "email" -> new Email(new MailSdk());
            case "sms" -> new Throttle(new Sms(new SmsSdk()), 100);
            default -> throw new IllegalArgumentException(kind);
        };
        return new Retry(c, 3);
    }
}

class Notifier {
    void notify(String kind, Message m) { Channels.of(kind).send(m); }
}`,

  'Expense splitter': String.raw`
import java.util.*;

// Value object: whole paise, never a double
record Money(long paise) {
    Money plus(Money o) { return new Money(paise + o.paise); }
    Money minus(Money o) { return new Money(paise - o.paise); }
}
record Transfer(String from, String to, Money amount) {}

// Strategy: one class for each kind of split
interface Split { Map<String, Money> shares(Money total); }

record Equal(List<String> people) implements Split {
    public Map<String, Money> shares(Money total) {
        long each = total.paise() / people.size(), left = total.paise() % people.size();
        Map<String, Money> out = new LinkedHashMap<>();
        for (String p : people) out.put(p, new Money(each + (left-- > 0 ? 1 : 0)));
        return out;
    }
}
record Exact(Map<String, Money> parts) implements Split {
    public Map<String, Money> shares(Money total) {
        long sum = parts.values().stream().mapToLong(Money::paise).sum();
        if (sum != total.paise()) throw new IllegalArgumentException("Shares do not add up");
        return parts;
    }
}

// Observer: a failed notification does not fail the expense
interface Listener { void added(String payer, Money total); }

class Group {
    private final Map<String, Money> balance = new HashMap<>(); // Hash map: who is owed
    private final List<Listener> listeners = new ArrayList<>();

    void listen(Listener l) { listeners.add(l); }

    void addExpense(String payer, Money total, Split split) {
        Map<String, Money> shares = split.shares(total); // fails before any change
        balance.merge(payer, total, Money::plus);
        shares.forEach((p, m) ->
            balance.put(p, balance.getOrDefault(p, new Money(0)).minus(m)));
        for (Listener l : listeners) {
            try { l.added(payer, total); }
            catch (RuntimeException e) { System.err.println("Not notified: " + e); }
        }
    }

    // Priority queues: largest debt meets largest credit
    List<Transfer> settle() {
        record Open(String who, long amount) {}
        Comparator<Open> largest = Comparator.comparingLong(Open::amount).reversed();
        PriorityQueue<Open> owed = new PriorityQueue<>(largest);
        PriorityQueue<Open> owes = new PriorityQueue<>(largest);
        balance.forEach((p, m) -> {
            if (m.paise() > 0) owed.add(new Open(p, m.paise()));
            if (m.paise() < 0) owes.add(new Open(p, -m.paise()));
        });
        List<Transfer> out = new ArrayList<>();
        while (!owed.isEmpty() && !owes.isEmpty()) {
            Open to = owed.poll(), from = owes.poll();
            long pay = Math.min(to.amount(), from.amount());
            out.add(new Transfer(from.who(), to.who(), new Money(pay)));
            if (to.amount() > pay) owed.add(new Open(to.who(), to.amount() - pay));
            if (from.amount() > pay) owes.add(new Open(from.who(), from.amount() - pay));
        }
        return out;
    }
}`,

  'Seat booking': String.raw`
import java.time.*;
import java.util.*;

// State: free, held, sold
enum Status { FREE, HELD, SOLD }

class Seat {
    final String id;
    private Status status = Status.FREE;
    private String holder;
    private Instant until;

    Seat(String id) { this.id = id; }

    // An old hold expires when someone looks, so a sold seat is never released
    Status status(Instant now) {
        if (status == Status.HELD && !now.isBefore(until)) {
            status = Status.FREE;
            holder = null;
        }
        return status;
    }
    boolean heldBy(String user, Instant now) {
        return status(now) == Status.HELD && holder.equals(user);
    }
    void hold(String user, Instant until) {
        status = Status.HELD;
        holder = user;
        this.until = until;
    }
    void sell() { status = Status.SOLD; }
}

// Strategy: prices live outside Seat
interface Pricing { long paise(Seat s); }

// Observer: every open seat map hears about a change
interface SeatMap { void changed(String seatId, Status s); }

class BookingService {
    private static final Duration HOLD = Duration.ofMinutes(10);
    private final Map<String, Seat> seats = new TreeMap<>();
    private final Clock clock; // Injected clock: a test moves time itself
    private final Pricing pricing;
    private final List<SeatMap> maps;

    BookingService(List<Seat> all, Clock clock, Pricing pricing, List<SeatMap> maps) {
        all.forEach(s -> seats.put(s.id, s));
        this.clock = clock;
        this.pricing = pricing;
        this.maps = List.copyOf(maps);
    }

    boolean hold(String user, Set<String> ids) {
        return locked(sorted(ids), 0, () -> {
            Instant now = clock.instant();
            for (String id : ids)
                if (seats.get(id).status(now) != Status.FREE) return false;
            ids.forEach(id -> seats.get(id).hold(user, now.plus(HOLD)));
            return true;
        }) && tell(ids, Status.HELD);
    }

    OptionalLong confirm(String user, Set<String> ids) {
        boolean sold = locked(sorted(ids), 0, () -> {
            Instant now = clock.instant();
            for (String id : ids)
                if (!seats.get(id).heldBy(user, now)) return false;
            ids.forEach(id -> seats.get(id).sell());
            return true;
        });
        if (!sold) return OptionalLong.empty();
        tell(ids, Status.SOLD);
        return OptionalLong.of(ids.stream().mapToLong(id -> pricing.paise(seats.get(id))).sum());
    }

    // Mutex: one lock for each seat, always taken in the same order
    private boolean locked(List<String> ids, int i, java.util.function.BooleanSupplier work) {
        if (i == ids.size()) return work.getAsBoolean();
        synchronized (seats.get(ids.get(i))) { return locked(ids, i + 1, work); }
    }
    private List<String> sorted(Set<String> ids) { return ids.stream().sorted().toList(); }

    private boolean tell(Set<String> ids, Status s) {
        maps.forEach(m -> ids.forEach(id -> m.changed(id, s)));
        return true;
    }
}`,

  'Token bucket': String.raw`
import java.time.*;
import java.util.concurrent.*;
import java.util.function.Supplier;

// Strategy: one algorithm, replaceable without touching a caller
interface Limit { boolean allow(); }

class TokenBucket implements Limit {
    private final double capacity, perSecond;
    private final Clock clock; // Injected clock: tests do not sleep
    private double tokens;
    private Instant last;

    TokenBucket(double capacity, double perSecond, Clock clock) {
        this.capacity = capacity;
        this.perSecond = perSecond;
        this.clock = clock;
        this.tokens = capacity;
        this.last = clock.instant();
    }

    // Mutex: refill and take are one step
    public synchronized boolean allow() {
        Instant now = clock.instant();
        double seconds = Math.max(0, Duration.between(last, now).toNanos() / 1e9);
        tokens = Math.min(capacity, tokens + seconds * perSecond);
        last = now;
        if (tokens < 1) return false;
        tokens--;
        return true;
    }
}

class Limiter {
    // Hash map: a bucket for each user
    private final ConcurrentMap<String, Limit> limits = new ConcurrentHashMap<>();
    private final Supplier<Limit> fresh;

    Limiter(Supplier<Limit> fresh) { this.fresh = fresh; }

    boolean allow(String user) {
        return limits.computeIfAbsent(user, u -> fresh.get()).allow();
    }
}`,

  'Chess': String.raw`
import java.util.*;

record Pos(int file, int rank) {
    boolean onBoard() { return file >= 0 && file < 8 && rank >= 0 && rank < 8; }
}
record Piece(boolean white, char name, Movement movement) {}

// Strategy: how each piece moves. Pawn and castling rules go here in the same way.
interface Movement { Set<Pos> from(Pos p, boolean white, Map<Pos, Piece> board); }

record Steps(int[][] dirs, boolean slides) implements Movement {
    public Set<Pos> from(Pos p, boolean white, Map<Pos, Piece> board) {
        Set<Pos> out = new HashSet<>();
        for (int[] d : dirs) {
            Pos to = new Pos(p.file() + d[0], p.rank() + d[1]);
            while (to.onBoard()) {
                Piece hit = board.get(to);
                if (hit == null || hit.white() != white) out.add(to);
                if (hit != null || !slides) break;
                to = new Pos(to.file() + d[0], to.rank() + d[1]);
            }
        }
        return out;
    }
}

// Factory: setup and promotion build pieces in one place
class Pieces {
    static final int[][] ROOK = {{1,0},{-1,0},{0,1},{0,-1}};
    static final int[][] BISHOP = {{1,1},{1,-1},{-1,1},{-1,-1}};
    static final int[][] ALL = {{1,0},{-1,0},{0,1},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}};
    static final int[][] KNIGHT = {{1,2},{2,1},{-1,2},{-2,1},{1,-2},{2,-1},{-1,-2},{-2,-1}};

    static Piece create(char name, boolean white) {
        return new Piece(white, name, switch (name) {
            case 'R' -> new Steps(ROOK, true);
            case 'B' -> new Steps(BISHOP, true);
            case 'Q' -> new Steps(ALL, true);
            case 'K' -> new Steps(ALL, false);
            case 'N' -> new Steps(KNIGHT, false);
            default -> throw new IllegalArgumentException("" + name);
        });
    }
}

record Memento(Map<Pos, Piece> board, boolean whiteTurn, State state) {}
enum State { PLAYING, CHECK, MATE, DRAW }

// Command: a move is an object, so history is a list of them
record Move(Pos from, Pos to) {
    void apply(Map<Pos, Piece> board) { board.put(to, board.remove(from)); }
}

class Game {
    private final Map<Pos, Piece> board;
    private final Deque<Memento> past = new ArrayDeque<>();
    private boolean whiteTurn = true;
    private State state = State.PLAYING;

    Game(Map<Pos, Piece> start) { board = new HashMap<>(start); }
    State state() { return state; }

    boolean play(Move m) {
        if (state == State.MATE || state == State.DRAW) return false; // State: game over
        if (!legal(m)) return false;
        past.push(new Memento(Map.copyOf(board), whiteTurn, state));  // Memento: for undo
        m.apply(board);
        whiteTurn = !whiteTurn;
        boolean check = inCheck(board, whiteTurn), stuck = !canMove();
        state = stuck ? (check ? State.MATE : State.DRAW)
                      : (check ? State.CHECK : State.PLAYING);
        return true;
    }

    void undo() {
        if (past.isEmpty()) return;
        Memento m = past.pop();
        board.clear();
        board.putAll(m.board());
        whiteTurn = m.whiteTurn();
        state = m.state();
    }

    // The game's rule, not a piece's: never leave your own king in check
    private boolean legal(Move m) {
        Piece p = board.get(m.from());
        if (p == null || p.white() != whiteTurn) return false;
        if (!p.movement().from(m.from(), whiteTurn, board).contains(m.to())) return false;
        Map<Pos, Piece> next = new HashMap<>(board);
        m.apply(next);
        return !inCheck(next, whiteTurn);
    }
    private boolean canMove() {
        return board.entrySet().stream()
            .filter(e -> e.getValue().white() == whiteTurn)
            .anyMatch(e -> e.getValue().movement().from(e.getKey(), whiteTurn, board)
                .stream().anyMatch(to -> legal(new Move(e.getKey(), to))));
    }
    private static boolean inCheck(Map<Pos, Piece> b, boolean white) {
        return b.entrySet().stream().filter(e -> e.getValue().white() != white)
            .flatMap(e -> e.getValue().movement().from(e.getKey(), !white, b).stream())
            .map(b::get).anyMatch(p -> p != null && p.name() == 'K');
    }
}`,

  'File system': String.raw`
import java.util.*;

// Composite: files and folders are both nodes
interface Node {
    String name();
    List<Node> children();
    <R> R accept(Visitor<R> v);
}
record FileNode(String name, long bytes) implements Node {
    public List<Node> children() { return List.of(); }
    public <R> R accept(Visitor<R> v) { return v.file(this); }
}
record Folder(String name, List<Node> children) implements Node {
    public <R> R accept(Visitor<R> v) { return v.folder(this); }
}

// Visitor: a new report is a new class
interface Visitor<R> {
    R file(FileNode f);
    R folder(Folder f);
}
class Size implements Visitor<Long> {
    public Long file(FileNode f) { return f.bytes(); }
    public Long folder(Folder f) {
        return f.children().stream().mapToLong(n -> n.accept(this)).sum();
    }
}

// Iterator: one walk, without recursion, for every feature
class Walk implements Iterator<Node> {
    private final Deque<Node> stack = new ArrayDeque<>();
    Walk(Node root) { stack.push(root); }

    public boolean hasNext() { return !stack.isEmpty(); }
    public Node next() {
        Node n = stack.pop();
        for (int i = n.children().size() - 1; i >= 0; i--) stack.push(n.children().get(i));
        return n;
    }
}

interface Files {
    long size(Node n);
    List<String> find(Node root, String part);
}
class RealFiles implements Files {
    public long size(Node n) { return n.accept(new Size()); }
    public List<String> find(Node root, String part) {
        List<String> out = new ArrayList<>();
        new Walk(root).forEachRemaining(n -> {
            if (n.name().contains(part)) out.add(n.name());
        });
        return out;
    }
}

// Proxy: the same interface, with access checked once, in front
interface Access { boolean canRead(String user, Node n); }

record GuardedFiles(Files real, Access access, String user) implements Files {
    public long size(Node n) { check(n); return real.size(n); }
    public List<String> find(Node root, String part) {
        check(root);
        return real.find(root, part);
    }
    private void check(Node root) {
        new Walk(root).forEachRemaining(n -> {
            if (!access.canRead(user, n)) throw new SecurityException(n.name());
        });
    }
}

class Shell {
    private final Files files;
    Shell(Files files) { this.files = files; }
    void du(Node n) { System.out.println(files.size(n) + "  " + n.name()); }
}`,

  'Text editor': String.raw`
import java.util.*;

// Flyweight: one Glyph for each letter and style, shared by the whole document
record Glyph(char c, String style) {
    private static final Map<Glyph, Glyph> POOL = new HashMap<>();
    static Glyph of(char c, String style) {
        return POOL.computeIfAbsent(new Glyph(c, style), g -> g);
    }
}

// Observer: the ruler, outline and word count listen
interface View { void refresh(Document d); }

// Memento: the text and the cursor, together
record Snapshot(List<Glyph> text, int cursor) {}

class Document {
    private final List<Glyph> text = new ArrayList<>();
    private final List<View> views = new ArrayList<>();
    private int cursor;

    void watch(View v) { views.add(v); }

    void insert(String s, String style) {
        for (char c : s.toCharArray()) text.add(cursor++, Glyph.of(c, style));
        changed();
    }
    void backspace() {
        if (cursor == 0) return;
        text.remove(--cursor);
        changed();
    }
    Snapshot save() { return new Snapshot(List.copyOf(text), cursor); }
    void restore(Snapshot s) {
        text.clear();
        text.addAll(s.text());
        cursor = s.cursor();
        changed();
    }
    String plain() {
        StringBuilder b = new StringBuilder();
        text.forEach(g -> b.append(g.c()));
        return b.toString();
    }
    private void changed() { views.forEach(v -> v.refresh(this)); }
}

// Command: menu, shortcut and toolbar share one object
interface Edit { void apply(Document d); }

record Type(String s, String style) implements Edit {
    public void apply(Document d) { d.insert(s, style); }
}
record Backspace() implements Edit {
    public void apply(Document d) { d.backspace(); }
}

class Editor {
    private final Document doc;
    private final Deque<Snapshot> undo = new ArrayDeque<>(), redo = new ArrayDeque<>();

    Editor(Document doc) { this.doc = doc; }

    void run(Edit e) {
        undo.push(doc.save());
        redo.clear(); // a new edit ends the old future
        e.apply(doc);
    }
    void undo() { swap(undo, redo); }
    void redo() { swap(redo, undo); }

    private void swap(Deque<Snapshot> from, Deque<Snapshot> to) {
        if (from.isEmpty()) return;
        to.push(doc.save());
        doc.restore(from.pop());
    }
}`,

  'Pub-sub': String.raw`
import java.util.*;
import java.util.concurrent.*;

record Event(String topic, String body) {}

// Observer: the publisher knows only this interface
interface Subscriber { void on(Event e) throws Exception; }

// Strategy: try again after a wait, or give up with a negative number
interface RetryRule { long waitMs(int failures); }

record Backoff(int max, long firstMs) implements RetryRule {
    public long waitMs(int failures) {
        return failures > max ? -1 : firstMs << (failures - 1);
    }
}

// Blocking queue: one for each subscriber, so a slow one delays nobody else
class Mailbox implements Runnable {
    private final BlockingQueue<Event> queue = new ArrayBlockingQueue<>(1_000);
    private final Subscriber sub;
    private final RetryRule rule;
    final Queue<Event> dead = new ConcurrentLinkedQueue<>();

    Mailbox(Subscriber sub, RetryRule rule) {
        this.sub = sub;
        this.rule = rule;
    }
    void offer(Event e) {
        if (!queue.offer(e)) dead.add(e); // the limit stops a memory leak
    }

    public void run() {
        try { while (true) deliver(queue.take()); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
    private void deliver(Event e) throws InterruptedException {
        for (int failures = 1; ; failures++) {
            try { sub.on(e); return; }
            catch (InterruptedException x) { throw x; }
            catch (Exception x) {
                long wait = rule.waitMs(failures);
                if (wait < 0) { dead.add(e); return; }
                Thread.sleep(wait);
            }
        }
    }
}

class Publisher {
    // Hash map: a topic leads straight to its subscribers
    private final Map<String, List<Mailbox>> topics = new ConcurrentHashMap<>();

    Mailbox subscribe(String topic, Subscriber s, RetryRule rule) {
        Mailbox box = new Mailbox(s, rule);
        topics.computeIfAbsent(topic, t -> new CopyOnWriteArrayList<>()).add(box);
        Thread t = new Thread(box, "sub-" + topic);
        t.setDaemon(true);
        t.start();
        return box;
    }
    void publish(Event e) {
        topics.getOrDefault(e.topic(), List.of()).forEach(b -> b.offer(e));
    }
}`,

  'Cash machine': String.raw`
import java.util.*;

interface Bank {
    boolean checkPin(String card, String pin);
    boolean debit(String card, int amount);
    void reverse(String card, int amount);
}

// Proxy: stands in for the bank and keeps network code out of the machine
interface Link { String call(String... words); }

record RemoteBank(Link link) implements Bank {
    public boolean checkPin(String c, String p) { return ok("PIN", c, p); }
    public boolean debit(String c, int a) { return ok("DEBIT", c, "" + a); }
    public void reverse(String c, int a) { ok("REVERSE", c, "" + a); }
    private boolean ok(String... words) { return "OK".equals(link.call(words)); }
}

// Chain of responsibility: each note gives what it can and passes on the rest
class Notes {
    private final int value;
    private final Notes next;
    private int count;
    Notes(int value, int count, Notes next) {
        this.value = value; this.count = count; this.next = next;
    }
    // Fewer of this note are tried when the rest cannot be made up
    boolean give(int amount, List<Integer> out) {
        if (amount == 0) return true;
        for (int n = Math.min(count, amount / value); n >= 0; n--) {
            int rest = amount - n * value, size = out.size();
            for (int i = 0; i < n; i++) out.add(value);
            if (rest == 0 || (next != null && next.give(rest, out))) {
                count -= n;
                return true;
            }
            out.subList(size, out.size()).clear();
        }
        return false;
    }
}

// Command: the withdrawal is an object, and its log says how far it got
record Withdraw(String card, int amount) {
    List<Integer> run(Bank bank, Notes notes, List<String> log) {
        log.add("START " + this); // before any money moves
        if (!bank.debit(card, amount)) { log.add("REFUSED " + this); return List.of(); }
        log.add("DEBITED " + this);
        List<Integer> out = new ArrayList<>();
        if (!notes.give(amount, out)) {
            bank.reverse(card, amount);
            log.add("REVERSED " + this);
            return List.of();
        }
        log.add("DONE " + this);
        return out;
    }
}

// State: cash cannot be asked for before the PIN is checked
interface State {
    default State card(String card) { throw new IllegalStateException("Card"); }
    default State pin(String pin) { throw new IllegalStateException("PIN"); }
    default State amount(int amount) { throw new IllegalStateException("Amount"); }
}

class ATM {
    private final Bank bank;
    private final Notes notes;
    final List<String> log = new ArrayList<>(); // write this to disk in a real machine
    final List<Integer> tray = new ArrayList<>();
    private State state = new NoCard();

    ATM(Bank bank, Notes notes) { this.bank = bank; this.notes = notes; }
    void card(String c) { state = state.card(c); }
    void pin(String p) { state = state.pin(p); }
    void amount(int a) { state = state.amount(a); }

    class NoCard implements State {
        public State card(String c) { return new HasCard(c); }
    }
    class HasCard implements State {
        private final String card;
        HasCard(String card) { this.card = card; }
        public State pin(String p) {
            return bank.checkPin(card, p) ? new Ready(card) : new NoCard();
        }
    }
    class Ready implements State {
        private final String card;
        Ready(String card) { this.card = card; }
        public State amount(int a) {
            if (a <= 0) return this;
            tray.addAll(new Withdraw(card, a).run(bank, notes, log));
            return new NoCard();
        }
    }
}`,

  'Payment gateway': String.raw`
import java.util.*;

record Order(String id, long paise) {}
record Receipt(String orderId, String provider, long paise) {}

// Provider SDKs: different names for the same thing
class AlphaSdk {
    String charge(String ref, long paise) { return "ok:" + paise; }
    long feeFor(long paise) { return paise * 2 / 100; }
}
class BetaSdk {
    Map<String, Object> pay(Map<String, Object> req) {
        return Map.of("success", true, "amt", req.get("amt"));
    }
}

// Template method: the order of the steps is fixed
abstract class Provider {
    final Receipt pay(Order o) {
        if (o.paise() <= 0) throw new IllegalArgumentException("Amount");
        long taken = charge(o);
        if (taken != o.paise()) throw new IllegalStateException("Amount does not match");
        return new Receipt(o.id(), name(), taken);
    }
    abstract String name();
    abstract long fee(long paise);
    protected abstract long charge(Order o); // returns what was really taken
}

// Adapter: each one translates a single SDK
class Alpha extends Provider {
    private final AlphaSdk sdk = new AlphaSdk();
    String name() { return "alpha"; }
    long fee(long paise) { return sdk.feeFor(paise); }
    protected long charge(Order o) {
        String[] reply = sdk.charge(o.id(), o.paise()).split(":");
        if (!reply[0].equals("ok")) throw new IllegalStateException("Declined");
        return Long.parseLong(reply[1]);
    }
}
class Beta extends Provider {
    private final BetaSdk sdk = new BetaSdk();
    String name() { return "beta"; }
    long fee(long paise) { return 5_00; }
    protected long charge(Order o) {
        Map<String, Object> r = sdk.pay(Map.of("key", o.id(), "amt", o.paise()));
        if (!Boolean.TRUE.equals(r.get("success")))
            throw new IllegalStateException("Declined");
        return (Long) r.get("amt");
    }
}

// Strategy: how a provider is chosen
interface Route { Provider choose(List<Provider> all, Order o); }

class Cheapest implements Route {
    public Provider choose(List<Provider> all, Order o) {
        return Collections.min(all, Comparator.comparingLong(p -> p.fee(o.paise())));
    }
}

// Facade: the one call that checkout knows
class Payments {
    private final List<Provider> providers;
    private final Route route;
    Payments(List<Provider> providers, Route route) {
        this.providers = List.copyOf(providers);
        this.route = route;
    }
    Receipt pay(Order o) { return route.choose(providers, o).pay(o); }
}

class Checkout {
    private final Payments payments;
    Checkout(Payments payments) { this.payments = payments; }
    Receipt buy(String orderId, long paise) {
        return payments.pay(new Order(orderId, paise));
    }
}`,
};
