const api = axios.create({ baseURL: 'https://gorest.co.in/public/v3' });

const ERROR_TEXTS = new Map([
    [401, 'Токен отсутствует или недействителен'],
    [403, 'У токена нет прав на это действие'],
    [429, 'Слишком много запросов, подождите минуту'],
]);

const getToken = () => {
    const cookie = document.cookie.split('; ').find((item) => item.startsWith('token='));
    if (!cookie) return '';
    const [, value] = cookie.split('=');
    return decodeURIComponent(value);
};

const saveToken = (token) => {
    document.cookie = `token=${encodeURIComponent(token)}; max-age=2592000; path=/; SameSite=Strict`;
};

const removeToken = () => {
    document.cookie = 'token=; max-age=0; path=/; SameSite=Strict';
};

api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

const getAll = (url, params = {}, items = []) => api
    .get(url, { params: { ...params, 'page[size]': 100 } })
    .then(({ data: { data, meta } }) => {
        const result = items.concat(data);
        if (!meta.has_more) return result;
        return getAll(url, { ...params, 'page[after]': meta.next_cursor }, result);
    });

const getErrorText = ({ response }) => {
    if (!response) return 'Нет соединения с сервером';
    const { status, data } = response;
    if (ERROR_TEXTS.has(status)) return ERROR_TEXTS.get(status);
    if (!data.errors) return data.detail ?? `Ошибка ${status}`;
    return data.errors
        .map(({ pointer, detail }) => `${pointer.slice(1)}: ${detail}`)
        .join('; ');
};