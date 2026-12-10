/**
 * 金融级精度运算工具
 *
 * 背景：JS 的 number 为 IEEE-754 双精度浮点数，存在精度丢失
 * （如 0.1 + 0.2 === 0.30000000000000004），且过大/过小的数值会被
 * 转为科学计数法（如 String(1e-7) === '1e-7'）。
 *
 * 实现方式：内部以「符号 + 纯数字字符串 + 小数位数」表示十进制数，
 * 全程字符串运算，不经过浮点数；支持科学计数法输入（如 '1.5e-8'、
 * 1e21），输出恒为普通十进制字符串（不会出现 e/E）。
 *
 * 注意：number 入参在传入前可能已被浮点数截断精度，金额等高精度
 * 场景建议直接传字符串，如 add('9007199254740993', '1')。
 *
 * @example
 * add(0.1, 0.2)                      // '0.3'
 * add('1e-7', '0.0000002')           // '0.0000003'
 * mul('1.23456789', '100000000')     // '123456789'
 * div('1', '3', 8)                   // '0.33333333'
 * toFixed('2.675', 2)                // '2.68'
 * toPlainString(1e21)                // '1000000000000000000000'
 */
export type NumLike = number | string;

/** 舍入模式 */
export type RoundingMode =
    | 'halfUp' // 四舍五入（默认）
    | 'halfEven' // 银行家舍入（五取偶）
    | 'down' // 直接截断（向零取整）
    | 'up'; // 只要舍弃位非零就进位（远离零）

/** 除法默认保留的小数位数 */
export const DEFAULT_DIV_DP = 8;

/** 内部表示：真实值 = sign * Number(digits) / 10 ** scale */
interface DecimalValue {
    sign: 1 | -1;
    digits: string; // 无符号有效数字，无前导零，0 表示为 '0'
    scale: number; // 小数位数（非负整数）
}

const NUM_RE = /^([+-])?(\d+)?(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

function stripLeadingZeros(digits: string): string {
    const stripped = digits.replace(/^0+/, '');
    return stripped === '' ? '0' : stripped;
}

/** 解析 number/string（含科学计数法）为内部十进制表示 */
function parse(value: NumLike): DecimalValue {
    let str: string;
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) throw new Error(`非法数值: ${value}`);
        str = String(value);
    } else if (typeof value === 'string') {
        str = value.trim();
    } else {
        throw new TypeError(`不支持的数值类型: ${typeof value}`);
    }

    const m = NUM_RE.exec(str);
    const intPart = m?.[2] ?? '';
    const fracPart = m?.[3] ?? '';
    if (!m || (intPart === '' && fracPart === '')) {
        throw new Error(`无法解析数值: "${value}"`);
    }
    const exp = m[4] ? parseInt(m[4], 10) : 0;

    let digits = intPart + fracPart;
    let scale = fracPart.length - exp;
    if (scale < 0) {
        // 指数为正且大于小数位数：补零升级为整数
        digits += '0'.repeat(-scale);
        scale = 0;
    }
    digits = stripLeadingZeros(digits);
    while (scale > 0 && digits !== '0' && digits.endsWith('0')) {
        digits = digits.slice(0, -1);
        scale -= 1;
    }
    if (digits === '' || digits === '0') return { sign: 1, digits: '0', scale: 0 };
    return { sign: m[1] === '-' ? -1 : 1, digits, scale };
}

/** 内部表示转普通十进制字符串（自动去多余尾零，零恒为 '0'） */
function format(v: DecimalValue): string {
    const digits = stripLeadingZeros(v.digits);
    if (digits === '0') return '0';
    let scale = v.scale;
    let d = digits;
    while (scale > 0 && d.endsWith('0')) {
        d = d.slice(0, -1);
        scale -= 1;
    }
    let plain: string;
    if (scale === 0) {
        plain = d;
    } else if (d.length <= scale) {
        plain = `0.${'0'.repeat(scale - d.length)}${d}`;
    } else {
        plain = `${d.slice(0, d.length - scale)}.${d.slice(d.length - scale)}`;
    }
    return v.sign < 0 ? `-${plain}` : plain;
}

function cmpDigits(a: string, b: string): -1 | 0 | 1 {
    if (a.length !== b.length) return a.length < b.length ? -1 : 1;
    if (a === b) return 0;
    return a < b ? -1 : 1;
}

function addDigits(a: string, b: string): string {
    let i = a.length - 1;
    let j = b.length - 1;
    let carry = 0;
    const out: number[] = [];
    while (i >= 0 || j >= 0 || carry > 0) {
        const sum =
            (i >= 0 ? a.charCodeAt(i--) - 48 : 0) + (j >= 0 ? b.charCodeAt(j--) - 48 : 0) + carry;
        out.push(sum % 10);
        carry = sum >= 10 ? 1 : 0;
    }
    return out.reverse().join('') || '0';
}

/** 前置条件：a >= b */
function subDigits(a: string, b: string): string {
    let i = a.length - 1;
    let j = b.length - 1;
    let borrow = 0;
    const out: number[] = [];
    while (i >= 0) {
        let diff = a.charCodeAt(i--) - 48 - borrow - (j >= 0 ? b.charCodeAt(j--) - 48 : 0);
        if (diff < 0) {
            diff += 10;
            borrow = 1;
        } else {
            borrow = 0;
        }
        out.push(diff);
    }
    return stripLeadingZeros(out.reverse().join(''));
}

function mulDigits(a: string, b: string): string {
    if (a === '0' || b === '0') return '0';
    const res = new Array<number>(a.length + b.length).fill(0);
    for (let i = a.length - 1; i >= 0; i--) {
        const di = a.charCodeAt(i) - 48;
        for (let j = b.length - 1; j >= 0; j--) {
            res[i + j + 1] = (res[i + j + 1] ?? 0) + di * (b.charCodeAt(j) - 48);
        }
    }
    for (let k = res.length - 1; k > 0; k--) {
        const cur = res[k] ?? 0;
        if (cur >= 10) {
            res[k - 1] = (res[k - 1] ?? 0) + Math.floor(cur / 10);
            res[k] = cur % 10;
        }
    }
    return stripLeadingZeros(res.join(''));
}

/** 整数除法：返回 [商, 余数] */
function divModDigits(dividend: string, divisor: string): [string, string] {
    if (divisor === '0') throw new Error('除数不能为 0');
    const multiples = ['0'];
    for (let i = 1; i <= 9; i++) multiples.push(mulDigits(divisor, String(i)));

    let quotient = '';
    let remainder = '0';
    for (const ch of dividend) {
        remainder = stripLeadingZeros(remainder + ch);
        let d = 0;
        let next = multiples[d + 1];
        while (d < 9 && next !== undefined && cmpDigits(next, remainder) <= 0) {
            d += 1;
            next = multiples[d + 1];
        }
        const picked = multiples[d];
        if (d > 0 && picked !== undefined) remainder = subDigits(remainder, picked);
        quotient += String(d);
    }
    return [stripLeadingZeros(quotient), stripLeadingZeros(remainder)];
}

/** 将两数对齐到相同小数位数（右对齐补齐前导零，保证 cmpDigits/subDigits 的等长前提） */
function alignScale(a: DecimalValue, b: DecimalValue): [string, string, number] {
    const scale = Math.max(a.scale, b.scale);
    const ad = a.digits + '0'.repeat(scale - a.scale);
    const bd = b.digits + '0'.repeat(scale - b.scale);
    const len = Math.max(ad.length, bd.length);
    return [ad.padStart(len, '0'), bd.padStart(len, '0'), scale];
}

function addDecimals(da: DecimalValue, db: DecimalValue): string {
    const [ad, bd, scale] = alignScale(da, db);
    let sign: 1 | -1;
    let digits: string;
    if (da.sign === db.sign) {
        sign = da.sign;
        digits = addDigits(ad, bd);
    } else {
        // 对齐补零可能产生前导零（如 0 对齐到 8 位得 '00000000'），
        // cmpDigits 为纯字符串比较，须先去前导零
        const c = cmpDigits(stripLeadingZeros(ad), stripLeadingZeros(bd));
        if (c === 0) return '0';
        if (c > 0) {
            sign = da.sign;
            digits = subDigits(ad, bd);
        } else {
            sign = db.sign;
            digits = subDigits(bd, ad);
        }
    }
    return format({ sign, digits, scale });
}

/** 是否需要进位（根据被舍弃的数字判断） */
function shouldRoundUp(dropped: string, lastKeptDigit: number, mode: RoundingMode): boolean {
    const d0 = dropped.charCodeAt(0) - 48;
    switch (mode) {
        case 'down':
            return false;
        case 'up':
            return /[1-9]/.test(dropped);
        case 'halfUp':
            return d0 >= 5;
        case 'halfEven':
            return d0 > 5 || (d0 === 5 && (/[1-9]/.test(dropped.slice(1)) || lastKeptDigit % 2 === 1));
    }
}

/**
 * 精确加法，返回普通十进制字符串
 * @example add(0.1, 0.2) // '0.3'
 */
export function add(a: NumLike, b: NumLike): string {
    return addDecimals(parse(a), parse(b));
}

/**
 * 精确减法，返回普通十进制字符串
 * @example sub(1, 0.9) // '0.1'
 */
export function sub(a: NumLike, b: NumLike): string {
    const da = parse(a);
    const db = parse(b);
    db.sign = db.sign === 1 ? -1 : 1;
    return addDecimals(da, db);
}

/**
 * 精确乘法，返回普通十进制字符串
 * @example mul('0.000001', '100') // '0.1'
 */
export function mul(a: NumLike, b: NumLike): string {
    const da = parse(a);
    const db = parse(b);
    if (da.digits === '0' || db.digits === '0') return '0';
    const sign: 1 | -1 = da.sign === db.sign ? 1 : -1;
    return format({
        sign,
        digits: mulDigits(da.digits, db.digits),
        scale: da.scale + db.scale,
    });
}

/**
 * 精确除法，默认保留 8 位小数，超出部分四舍五入
 * @throws 除数为 0 或 dp 非法时抛错
 * @example div('1', '3') // '0.33333333'
 */
export function div(a: NumLike, b: NumLike, dp: number = DEFAULT_DIV_DP): string {
    if (!Number.isInteger(dp) || dp < 0) throw new Error(`dp 必须为非负整数: ${dp}`);
    const da = parse(a);
    const db = parse(b);
    if (db.digits === '0') throw new Error('除数不能为 0');
    if (da.digits === '0') return '0';

    const sign: 1 | -1 = da.sign === db.sign ? 1 : -1;
    // a / b = (A / B) * 10 ** (sb - sa)，需从 A/B 的小数展开中取 shift 位再舍入
    const shift = dp + db.scale - da.scale;
    let quotient: string;
    if (shift >= 0) {
        // 多取一位用于舍入
        const [q1] = divModDigits(da.digits + '0'.repeat(shift + 1), db.digits);
        const last = q1.charCodeAt(q1.length - 1) - 48;
        quotient =
            last >= 5 ? addDigits(q1.slice(0, -1), '1') : stripLeadingZeros(q1.slice(0, -1));
    } else {
        // 需要的是整数部分：A / (B * 10 ** p)，多取一位用于舍入
        const p = -shift;
        const [q1] = divModDigits(`${da.digits}0`, db.digits + '0'.repeat(p));
        const last = q1.charCodeAt(q1.length - 1) - 48;
        quotient =
            last >= 5 ? addDigits(q1.slice(0, -1), '1') : stripLeadingZeros(q1.slice(0, -1));
    }
    return format({ sign, digits: quotient, scale: dp });
}

/**
 * 舍入到指定小数位，返回普通十进制字符串（去尾零）
 * @example round('2.5', 0) // '3'；round('2.5', 0, 'halfEven') // '2'
 */
export function round(value: NumLike, dp = 0, mode: RoundingMode = 'halfUp'): string {
    if (!Number.isInteger(dp) || dp < 0) throw new Error(`dp 必须为非负整数: ${dp}`);
    const v = parse(value);
    if (v.digits === '0' || dp >= v.scale) return format(v);

    const cut = v.scale - dp;
    // 值小于 10 ** -dp 时 cut 超过数字长度：保留位为空，舍弃位补足前导零保证舍入位正确
    const kept = cut >= v.digits.length ? '' : v.digits.slice(0, v.digits.length - cut);
    const dropped =
        cut >= v.digits.length
            ? '0'.repeat(cut - v.digits.length) + v.digits
            : v.digits.slice(v.digits.length - cut);
    const lastKeptDigit = kept === '' ? 0 : kept.charCodeAt(kept.length - 1) - 48;
    const digits = shouldRoundUp(dropped, lastKeptDigit, mode) ? addDigits(kept, '1') : kept;
    return format({ sign: v.sign, digits, scale: dp });
}

/**
 * 舍入到指定小数位并保留恰好 dp 位小数（类似 Number.toFixed，但无浮点误差、
 * 无科学计数法、不受 IEEE-754 精度限制）
 * @example toFixed(1e-7, 10) // '0.0000001000'
 */
export function toFixed(value: NumLike, dp: number, mode: RoundingMode = 'halfUp'): string {
    if (!Number.isInteger(dp) || dp < 0) throw new Error(`dp 必须为非负整数: ${dp}`);
    const v = parse(value);
    if (v.digits === '0') return dp > 0 ? `0.${'0'.repeat(dp)}` : '0';

    let digits = v.digits;
    if (dp >= v.scale) {
        digits += '0'.repeat(dp - v.scale);
    } else {
        const cut = v.scale - dp;
        // 值小于 10 ** -dp 时 cut 超过数字长度：保留位为空，舍弃位补足前导零保证舍入位正确
        const kept = cut >= digits.length ? '' : digits.slice(0, digits.length - cut);
        const dropped =
            cut >= digits.length
                ? '0'.repeat(cut - digits.length) + digits
                : digits.slice(digits.length - cut);
        const lastKeptDigit = kept === '' ? 0 : kept.charCodeAt(kept.length - 1) - 48;
        digits = shouldRoundUp(dropped, lastKeptDigit, mode) ? addDigits(kept, '1') : kept;
    }
    digits = stripLeadingZeros(digits);

    let plain: string;
    if (dp === 0) {
        plain = digits;
    } else if (digits.length <= dp) {
        plain = `0.${'0'.repeat(dp - digits.length)}${digits}`;
    } else {
        plain = `${digits.slice(0, digits.length - dp)}.${digits.slice(digits.length - dp)}`;
    }
    return v.sign < 0 && digits !== '0' ? `-${plain}` : plain;
}

/**
 * 比较两数大小
 * @returns a < b 返回 -1；a === b 返回 0；a > b 返回 1
 */
export function cmp(a: NumLike, b: NumLike): -1 | 0 | 1 {
    const da = parse(a);
    const db = parse(b);
    if (da.sign !== db.sign) return da.sign === 1 ? 1 : -1;
    const [ad, bd] = alignScale(da, db);
    // 对齐补零可能产生前导零，须去除后再按字符串比较
    const c = cmpDigits(stripLeadingZeros(ad), stripLeadingZeros(bd));
    if (c === 0) return 0;
    return da.sign === 1 ? c : c === 1 ? -1 : 1;
}

export const eq = (a: NumLike, b: NumLike): boolean => cmp(a, b) === 0;
export const gt = (a: NumLike, b: NumLike): boolean => cmp(a, b) > 0;
export const gte = (a: NumLike, b: NumLike): boolean => cmp(a, b) >= 0;
export const lt = (a: NumLike, b: NumLike): boolean => cmp(a, b) < 0;
export const lte = (a: NumLike, b: NumLike): boolean => cmp(a, b) <= 0;

export function isZero(value: NumLike): boolean {
    return parse(value).digits === '0';
}

/** 转普通十进制字符串，科学计数法（含 number 自动转换的）会被展开 */
export function toPlainString(value: NumLike): string {
    return format(parse(value));
}

/** 转为 number（超大值可能变为 Infinity，精度受 number 限制） */
export function toNumber(value: NumLike): number {
    return Number(toPlainString(value));
}

/**
 * 金额格式化：舍入 + 千分位分隔
 * @example formatAmount('1234567.891', { dp: 2 }) // '1,234,567.89'
 */
export function formatAmount(
    value: NumLike,
    options: { dp?: number; mode?: RoundingMode; thousand?: boolean; zeroFill?: boolean } = {},
): string {
    const { dp = 2, mode = 'halfUp', thousand = true, zeroFill = true } = options;
    const str = zeroFill ? toFixed(value, dp, mode) : round(value, dp, mode);
    if (!thousand) return str;

    const negative = str.startsWith('-');
    const body = negative ? str.slice(1) : str;
    const [int = '', frac] = body.split('.');
    const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${negative ? '-' : ''}${grouped}${frac ? `.${frac}` : ''}`;
}
