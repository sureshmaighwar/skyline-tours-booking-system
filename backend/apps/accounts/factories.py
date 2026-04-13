"""
Factory Boy factories for accounts app.
"""
import factory
from django.contrib.auth import get_user_model
from apps.accounts.models import ROLE_SLUG_TO_DISPLAY, UserRole, UserType

User = get_user_model()


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    username = factory.Sequence(lambda n: f"user{n}")
    email = factory.Sequence(lambda n: f"user{n}@example.com")
    first_name = factory.Faker("first_name")
    last_name = factory.Faker("last_name")
    is_active = True
    is_verified = False

    @factory.lazy_attribute
    def username(self):
        return self.email.split("@")[0]

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        password = kwargs.pop("password", "TestPass123!")
        role = kwargs.pop("role", UserRole.CUSTOMER)
        if isinstance(role, UserRole):
            role = role.value
        slug = role.value if isinstance(role, UserRole) else role
        display = ROLE_SLUG_TO_DISPLAY.get(slug, "Customer")
        UserType.objects.get_or_create(type=display)
        return User.objects.create_user(password=password, role=slug, **kwargs)
