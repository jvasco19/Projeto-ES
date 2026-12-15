import jwt from 'jsonwebtoken';

// O JWT vai num cookie HttpOnly para o JavaScript da página não o conseguir ler
export const SESSION_COOKIE = 'ws_session';

function cookieOptions(req){
    return {
        httpOnly: true,
        // Secure só quando o pedido chega por HTTPS, em local corre em HTTP
        secure: req.secure,
        // Strict impede o browser de enviar o cookie em pedidos vindos de outros sites
        sameSite: 'strict',
        path: '/api',
    };
}

export function setSessionCookie(req, res, token){
    const {exp} = jwt.decode(token);
    res.cookie(SESSION_COOKIE, token, {...cookieOptions(req), expires: new Date(exp * 1000)});
}

export function clearSessionCookie(req, res){
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
}

export function readSessionCookie(req){
    for(const part of (req.headers.cookie ?? '').split(';')){
        const i = part.indexOf('=');
        if(i === -1) continue;
        if(part.slice(0, i).trim() === SESSION_COOKIE){
            return decodeURIComponent(part.slice(i + 1).trim());
        }
    }
    return null;
}
