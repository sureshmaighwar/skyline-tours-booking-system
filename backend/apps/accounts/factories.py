"""
Factory Boy factories for accounts app.
"""
import factory
from django.contrib.auth import get_user_model
from apps.accounts.models import UserRole, AuthProvider

User = get_user_model()


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    username = factory.Sequence(lambda n: f"user{n}")
    email = factory.Sequence(lambda n: f"user{n}@example.com")
    first_name = factory.Faker("first_name")
    last_name = factory.Faker("last_name")
    role = UserRole.CUSTOMER
    auth_provider = AuthProvider.EMAIL
    is_active = True
    is_staff = False
    is_superuser = False
    is_verified = False

    @factory.lazy_attribute
    def username(self):
        return self.email.split("@")[0]

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        password = kwargs.pop("password", "TestPass123!")
        obj = super()._create(model_class, *args, **kwargs)
        obj.set_password(password)
        obj.save(update_fields=["password"])
        return obj
