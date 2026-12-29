const PAGE_SIZE = 20;
const POST_PARAMS = { include: 'user' };
const COMMENTS_PARAMS = { include: 'user', sort: 'created_at' };
const UNKNOWN_AUTHOR = 'Неизвестный автор';
const USER_STATUSES = { active: 'Активен', inactive: 'Неактивен' };

let user = JSON.parse(localStorage.getItem('user'));

const message = document.querySelector('.message');
const profile = document.querySelector('.profile');
const main = document.querySelector('.main');

const feed = document.querySelector('.feed');
const feedList = document.querySelector('.feed-list');
const feedLoading = document.querySelector('.feed-loading');
const feedEmpty = document.querySelector('.feed-empty');
const filters = document.querySelector('.filters');
const authorSelect = document.querySelector('.filters-author');
const pagination = document.querySelector('.pagination');
const paginationPages = document.querySelector('.pagination-pages');

const usersSection = document.querySelector('.users');
const usersList = document.querySelector('.users-list');
const usersLoading = document.querySelector('.users-loading');

const postPage = document.querySelector('.post-page');
const postContent = document.querySelector('.post-page-content');
const postLoading = document.querySelector('.post-page-loading');
const commentsList = document.querySelector('.comments');

const modal = document.querySelector('.modal');
const modalForm = document.querySelector('.modal-window');
const modalFields = document.querySelector('.modal-fields');
const modalHint = document.querySelector('.modal-hint');
const modalError = modalForm.querySelector('.error');
const modalSubmit = document.querySelector('.modal-submit');

const postTemplate = document.querySelector('.post-template');
const userTemplate = document.querySelector('.user-template');
const commentTemplate = document.querySelector('.comment-template');
const pageTemplate = document.querySelector('.page-template');

const formatDate = (date) => new Date(date).toLocaleString('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
});

const show = (element, isVisible = true) => element.classList.toggle('hidden', !isVisible);
const hide = (element) => show(element, false);

const showError = (element, error) => {
    element.textContent = getErrorText(error);
    show(element);
};

const cloneTemplate = (template) => template.content.firstElementChild.cloneNode(true);

const fillCard = (card, prefix, fields) => {
    Object.entries(fields).forEach(([key, value]) => {
        card.querySelector(`.${prefix}-${key}`).textContent = value;
    });
};

const getLikes = () => JSON.parse(localStorage.getItem('likes')) ?? [];

const toggleLike = (button) => {
    const { id } = button.dataset;
    const likes = getLikes();
    const isLiked = likes.includes(id);
    const updated = isLiked ? likes.filter((item) => item !== id) : likes.concat(id);
    localStorage.setItem('likes', JSON.stringify(updated));
    button.classList.toggle('like-active', !isLiked);
};

const renderProfile = () => {
    if (!user) return;
    const { name } = user;
    fillCard(profile, 'profile', { avatar: name[0].toUpperCase(), name });
    show(profile);
};

const loadUsers = () => {
    show(usersLoading);
    return getAll('/users')
        .then((users) => {
            const sorted = users.toSorted((a, b) => a.name.localeCompare(b.name));
            const cards = sorted.map(({ name, email, status }) => {
                const card = cloneTemplate(userTemplate);
                fillCard(card, 'user', { name, email, status: USER_STATUSES[status] });
                card.querySelector('.user-status').classList.add(`badge-${status}`);
                return card;
            });

            const [placeholder] = authorSelect.options;
            const selected = authorSelect.value;
            const options = sorted.map(({ id, name }) => new Option(name, id));

            usersList.replaceChildren(...cards);
            authorSelect.replaceChildren(placeholder, ...options);
            authorSelect.value = selected;
        })
        .catch((error) => {
            showError(message, error);
        })
        .finally(() => {
            hide(usersLoading);
        });
};

const renderPagination = (page, total) => {
    const numbers = Array.from({ length: total }, (_, index) => index + 1)
        .filter((number) => number === 1 || number === total || Math.abs(number - page) <= 2);
    const buttons = numbers.map((number) => {
        const button = cloneTemplate(pageTemplate);
        button.textContent = number;
        button.dataset.page = number;
        button.classList.toggle('pagination-page-active', number === page);
        return button;
    });

    paginationPages.replaceChildren(...buttons);
    const prev = pagination.querySelector('.pagination-prev');
    const next = pagination.querySelector('.pagination-next');
    prev.dataset.page = page - 1;
    next.dataset.page = page + 1;
    prev.disabled = page === 1;
    next.disabled = page === total;
    show(pagination, total > 1);
};

const loadPosts = () => {
    const { sort, status, user_id: userId } = Object.fromEntries(new FormData(filters));
    const page = +pagination.dataset.page;
    const params = new URLSearchParams({
        ...POST_PARAMS,
        sort,
        'page[size]': PAGE_SIZE,
        'page[number]': page,
    });
    if (status) params.append('filter[status]', status);
    if (userId) params.append('filter[user_id]', userId);

    feedList.replaceChildren();
    hide(feedEmpty);
    show(feedLoading);
    hide(pagination);

    return api.get('/posts', { params })
        .then(({ data: { data, meta } }) => {
            const likes = getLikes();
            const cards = data.map(({ id, title, body, status: postStatus, created_at: createdAt, user: author }) => {
                const card = cloneTemplate(postTemplate);
                const name = author?.name ?? UNKNOWN_AUTHOR;
                const likeButton = card.querySelector('.like');
                fillCard(card, 'post', {
                    avatar: name[0].toUpperCase(),
                    author: name,
                    date: formatDate(createdAt),
                    title,
                    body,
                });
                card.querySelector('.post-link').href = `#post/${id}`;
                show(card.querySelector('.badge-draft'), postStatus === 'draft');
                likeButton.dataset.id = id;
                likeButton.classList.toggle('like-active', likes.includes(id));
                return card;
            });

            feedList.replaceChildren(...cards);
            show(feedEmpty, !data.length);
            renderPagination(page, Math.ceil(meta.total / PAGE_SIZE));
        })
        .catch((error) => {
            showError(message, error);
        })
        .finally(() => {
            hide(feedLoading);
        });
};

const openPage = (page) => {
    pagination.dataset.page = page;
    window.scrollTo({ top: 0 });
    loadPosts();
};

const loadPost = (id) => {
    hide(postContent);
    show(postLoading);

    Promise.all([
        api.get(`/posts/${id}`, { params: POST_PARAMS }),
        getAll('/comments', { ...COMMENTS_PARAMS, 'filter[post_id]': id }),
    ])
        .then(([{ data }, comments]) => {
            const { title, body, status, created_at: createdAt, user: author } = data;
            const { name = UNKNOWN_AUTHOR, email = '', status: authorStatus } = author ?? {};
            const statusText = USER_STATUSES[authorStatus] ?? '';
            const likeButton = postContent.querySelector('.like');

            fillCard(postContent, 'post-page', { title, date: formatDate(createdAt), body });
            show(postContent.querySelector('.badge-draft'), status === 'draft');
            likeButton.dataset.id = id;
            likeButton.classList.toggle('like-active', getLikes().includes(id));

            fillCard(postContent, 'author', { name, email, status: statusText });

            const commentItems = comments.map(({ body: commentBody, user: commentAuthor }) => {
                const item = cloneTemplate(commentTemplate);
                fillCard(item, 'comment', { author: commentAuthor?.name ?? UNKNOWN_AUTHOR, body: commentBody });
                return item;
            });

            postContent.querySelector('.comments-count').textContent = comments.length;
            commentsList.replaceChildren(...commentItems);
            show(postContent.querySelector('.comments-empty'), !comments.length);
            show(postContent);
        })
        .catch((error) => {
            showError(message, error);
        })
        .finally(() => {
            hide(postLoading);
        });
};

const route = () => {
    const [page, id] = location.hash.slice(1).split('/');
    const isUsers = page === 'users';
    const isPost = page === 'post' && !!id;
    const isFeed = !(isUsers || isPost);

    hide(message);
    show(usersSection, isUsers);
    show(postPage, isPost);
    show(feed, isFeed);
    document.querySelector('.nav-link-users').classList.toggle('nav-link-active', isUsers);
    document.querySelector('.nav-link-posts').classList.toggle('nav-link-active', isFeed);
    window.scrollTo({ top: 0 });

    if (isUsers) return;
    if (isPost) {
        loadPost(id);
        return;
    }
    loadPosts();
};

const createUser = (values) => api.post('/users', values).then(({ data }) => {
    user = data;
    localStorage.setItem('user', JSON.stringify(user));
    renderProfile();
    loadUsers();
});

const createPost = (values) => api
    .post('/posts', { ...values, user_id: user.id })
    .then(({ data: { id } }) => {
        location.hash = `post/${id}`;
    });

const authorize = ({ token }) => {
    const previous = getToken();
    saveToken(token.trim());
    return api.get('/access-tokens')
        .catch((error) => {
            if (error.response?.status === 403) return;
            if (previous) saveToken(previous);
            else removeToken();
            throw error;
        })
        .then(() => {
            hide(message);
            loadUsers();
            route();
        });
};

const FORMS = {
    user: {
        title: 'Новый пользователь',
        submitText: 'Создать',
        request: createUser,
        fields: [
            { label: 'Имя', name: 'name', type: 'text' },
            { label: 'Email', name: 'email', type: 'email' },
            {
                label: 'Статус',
                name: 'status',
                type: 'select',
                options: [['active', 'Активен'], ['inactive', 'Неактивен']],
            },
        ],
    },
    post: {
        title: 'Новый пост',
        submitText: 'Отправить',
        request: createPost,
        fields: [
            { label: 'Заголовок', name: 'title', type: 'text' },
            { label: 'Текст', name: 'body', type: 'textarea' },
            {
                label: 'Статус',
                name: 'status',
                type: 'select',
                options: [['published', 'Опубликовать'], ['draft', 'На рассмотрение']],
            },
        ],
    },
    token: {
        title: 'Авторизация',
        submitText: 'Сохранить',
        request: authorize,
        hint: 'Без токена доступно только чтение. Создайте токен и вставьте его сюда.',
        link: 'https://www.gorest.co.in/my/tokens',
        fields: [
            { label: 'Bearer-токен', name: 'token', type: 'text' },
        ],
    },
};

const createControl = ({ name, type, options }) => {
    if (type === 'select') {
        const select = document.createElement('select');
        select.name = name;
        select.append(...options.map(([value, text]) => new Option(text, value)));
        return select;
    }
    if (type === 'textarea') {
        const textarea = document.createElement('textarea');
        Object.assign(textarea, { name, rows: 6, required: true });
        return textarea;
    }
    const input = document.createElement('input');
    Object.assign(input, { name, type, required: true });
    return input;
};

const createField = (field) => {
    const label = document.createElement('label');
    label.className = 'field';
    label.append(field.label, createControl(field));
    return label;
};

const renderForm = (formName) => {
    const { title, submitText, fields, hint = '', link } = FORMS[formName];
    modalForm.dataset.form = formName;
    modalForm.querySelector('.modal-title').textContent = title;
    modalSubmit.textContent = submitText;
    modalSubmit.disabled = false;
    modalFields.replaceChildren(...fields.map(createField));

    modalHint.textContent = hint;
    show(modalHint, !!hint);
    if (link) {
        const anchor = document.createElement('a');
        Object.assign(anchor, { href: link, target: '_blank', textContent: 'Получить токен' });
        modalHint.append(' ', anchor);
    }
};

const openModal = (formName) => {
    if (modalForm.dataset.form !== formName) renderForm(formName);
    hide(modalError);
    show(modal);
};

const closeModal = () => hide(modal);

const openProtectedModal = (formName) => openModal(getToken() ? formName : 'token');

document.querySelector('.open-token-modal').addEventListener('click', (event) => {
    event.stopPropagation();
    openModal('token');
});

document.querySelector('.open-user-modal').addEventListener('click', (event) => {
    event.stopPropagation();
    openProtectedModal('user');
});

document.querySelector('.open-post-modal').addEventListener('click', (event) => {
    event.stopPropagation();
    openProtectedModal(user ? 'post' : 'user');
});

modalForm.addEventListener('click', (event) => event.stopPropagation());
document.querySelector('.modal-close').addEventListener('click', closeModal);
document.addEventListener('click', closeModal);

modalForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const { form: formName } = modalForm.dataset;
    const values = Object.fromEntries(new FormData(modalForm));
    const isSameForm = () => modalForm.dataset.form === formName;

    modalSubmit.disabled = true;
    hide(modalError);

    FORMS[formName].request(values)
        .then(() => {
            if (!isSameForm()) return;
            modalForm.reset();
            closeModal();
        })
        .catch((error) => {
            if (isSameForm()) showError(modalError, error);
        })
        .finally(() => {
            if (isSameForm()) modalSubmit.disabled = false;
        });
});

main.addEventListener('click', ({ target }) => {
    const button = target.closest('.like');
    if (!button) return;
    toggleLike(button);
});

filters.addEventListener('change', () => openPage(1));

pagination.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    openPage(+button.dataset.page);
});

window.addEventListener('hashchange', route);

renderProfile();
loadUsers();
route();