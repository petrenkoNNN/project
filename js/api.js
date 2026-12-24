const api = axios.create({ baseURL: 'https://gorest.co.in/public/v3' });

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
        const result = [...items, ...data];
        if (!meta.has_more) return result;
        return getAll(url, { ...params, 'page[after]': meta.next_cursor }, result);
    });

const getErrorText = ({ response }) => {
    if (!response) return 'Нет соединения с сервером';
    const { status, data } = response;
    if (status === 401) return 'Токен отсутствует или недействителен';
    if (status === 403) return 'У токена нет прав на это действие';
    if (status === 429) return 'Слишком много запросов, подождите минуту';
    if (!data.errors) return data.detail ?? `Ошибка ${status}`;
    return data.errors
        .map(({ pointer, detail }) => `${pointer.slice(1)}: ${detail}`)
        .join('; ');
};